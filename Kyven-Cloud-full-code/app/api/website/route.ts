import { syncCategories } from "@/lib/catalog";
import { permitted } from "@/auth";
import { db } from "@/lib/db";
import { revisions, settings, audit } from "@/lib/schema";
import { content } from "@/lib/content";
import { sameOrigin, throttle } from "@/lib/security";
import { tag } from "@/lib/studio";
import { eq } from "drizzle-orm";
import { z } from "zod";
function error(status: number, message: string) {
  return Response.json({ message }, { status });
}
export async function POST(r: Request) {
  if (!sameOrigin(r)) return error(403, "Invalid origin");
  const u = await permitted("website.edit");
  if (!u) return error(403, "Sign in as a website editor.");
  if (await throttle("site:" + u.id, 100))
    return error(429, "Try again later.");
  if (Number(r.headers.get("content-length")) > 600000)
    return error(413, "Content is too large.");
  const parsed = z
    .object({
      action: z.enum(["publish", "draft", "restore", "discard"]),
      token: z.string(),
      data: content.optional(),
      id: z.uuid().optional(),
    })
    .safeParse(await r.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return error(400, i.path.slice(1).join(" › ") + ": " + i.message);
  }
  const { action, data, id, token } = parsed.data;
  return db.transaction(async (tx) => {
    const [live] = await tx
      .select()
      .from(settings)
      .where(eq(settings.key, "storefront"))
      .for("update");
    const [draft] = await tx
      .select()
      .from(settings)
      .where(eq(settings.key, "draft"));
    if (token !== tag(draft?.value ?? live.value))
      return error(409, "Another editor saved changes. Reload before saving.");
    const value =
      action === "discard"
        ? live.value
        : action === "restore" && id
          ? (await tx.select().from(revisions).where(eq(revisions.id, id)))[0]
              ?.snapshot
          : data;
    if (!value) return error(400, "Choose a valid version");
    if (action === "publish") {
      await syncCategories(tx, value.categories);
      await tx.insert(revisions).values({ user: u.id, snapshot: live.value });
      await tx
        .update(settings)
        .set({ value })
        .where(eq(settings.key, "storefront"));
    }
    const [saved] = await tx
      .insert(settings)
      .values({ key: "draft", value })
      .onConflictDoUpdate({ target: settings.key, set: { value } })
      .returning();
    await tx.insert(audit).values({ user: u.id, event: "Website: " + action });
    return Response.json({
      token: tag(saved.value),
      data: content.parse(saved.value),
    });
  });
}
