import { actor } from "@/auth";
import { db, site } from "@/lib/db";
import { audit, interests } from "@/lib/schema";
import { sameOrigin } from "@/lib/security";
import { eq } from "drizzle-orm";
import { z } from "zod";
export async function POST(r: Request) {
  if (!sameOrigin(r)) return new Response(null, { status: 403 });
  const u = await actor();
  if (!u) return new Response(null, { status: 401 });
  const items = (await site()).categories.map((c) => c.name);
  const data = z
    .array(z.enum(items))
    .max(items.length)
    .safeParse(await r.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  await db.transaction(async (tx) => {
    await tx.delete(interests).where(eq(interests.user, u.id));
    if (data.data.length)
      await tx
        .insert(interests)
        .values(
          [...new Set(data.data)].map((category) => ({ user: u.id, category })),
        );
    await tx
      .insert(audit)
      .values({ user: u.id, event: "Hosting interests updated" });
  });
  return new Response(null, { status: 204 });
}
