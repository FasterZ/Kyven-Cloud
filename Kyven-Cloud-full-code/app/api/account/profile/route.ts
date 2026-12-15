import { actor } from "@/auth";
import { db } from "@/lib/db";
import { audit, users } from "@/lib/schema";
import { sameOrigin, throttle } from "@/lib/security";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

const profileChange = z
  .object({
    name: z.string().trim().min(2).max(60),
    version: z.number().int().positive(),
  })
  .strict();

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const currentActor = await actor();
  if (!currentActor) return new Response(null, { status: 401 });
  if (await throttle(`profile:${currentActor.id}`, 20))
    return new Response(null, { status: 429 });
  if (Number(request.headers.get("content-length")) > 4096)
    return new Response(null, { status: 413 });

  const parsed = profileChange.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return new Response(null, { status: 400 });
  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ version: users.profileVersion, role: users.role })
      .from(users)
      .where(eq(users.id, currentActor.id))
      .for("update");
    if (!row || row.role !== currentActor.role)
      return { kind: "unauthorized" as const };
    if (row.version !== parsed.data.version) return { kind: "stale" as const };
    const [saved] = await tx
      .update(users)
      .set({
        name: parsed.data.name,
        profileVersion: row.version + 1,
      })
      .where(
        and(
          eq(users.id, currentActor.id),
          eq(users.profileVersion, parsed.data.version),
        ),
      )
      .returning({ name: users.name, version: users.profileVersion });
    if (!saved) return { kind: "stale" as const };
    await tx.insert(audit).values({
      user: currentActor.id,
      event: "Account profile updated",
    });
    return { kind: "saved" as const, ...saved };
  });
  if (result.kind === "unauthorized")
    return new Response(null, { status: 401 });
  if (result.kind === "stale") return new Response(null, { status: 409 });
  return Response.json(result, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
