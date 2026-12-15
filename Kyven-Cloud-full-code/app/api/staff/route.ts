import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { ownerOperation } from "@/lib/step-up";
import { actor } from "@/auth";
import { sameOrigin } from "@/lib/security";
import { roles, grants, audit, sessions, users } from "@/lib/schema";
import { actions, allowed, staffRoles } from "@/lib/roles";
const role = z.enum(staffRoles),
  granted = z.array(z.enum(actions)).max(actions.length);
const schema = z
  .object({
    password: z.string().min(12).max(128),
    code: z.string().regex(/^\d{6}$/),
    request: z.discriminatedUnion("action", [
      z.object({
        action: z.literal("grants"),
        role,
        prior: granted,
        selected: granted,
      }),
      z.object({
        action: z.literal("access"),
        id: z.uuid(),
        prior: role,
        role,
      }),
    ]),
  })
  .strict();
const response = (status: number) => new Response(null, { status });
export async function POST(req: Request) {
  if (!sameOrigin(req)) return response(403);
  const initial = await actor();
  if (!initial?.verified || initial.role !== "Super Admin")
    return response(403);
  if (Number(req.headers.get("content-length")) > 4096) return response(413);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return response(400);
  const { password, code, request: r } = parsed.data;
  try {
    return await ownerOperation(password, code, async (tx, owner) => {
      if (r.action === "grants") {
        const selected = [...new Set(r.selected)].sort();
        if (selected.some((g) => !allowed[r.role].includes(g)))
          return response(403);
        await tx
          .select()
          .from(roles)
          .where(eq(roles.name, r.role))
          .for("update");
        const filter = and(
          eq(grants.role, r.role),
          inArray(grants.action, actions),
        );
        const old = (await tx.select().from(grants).where(filter))
          .map((x) => x.action)
          .sort();
        if (old.join() !== r.prior.sort().join()) return response(409);
        await tx.delete(grants).where(filter);
        if (selected.length)
          await tx
            .insert(grants)
            .values(selected.map((action) => ({ action, role: r.role })));
        await tx.delete(sessions).where(eq(sessions.role, r.role));
        await tx.insert(audit).values({
          user: owner,
          event: `Permissions · ${r.role} · ${old.join(", ") || "none"} → ${selected.join(", ") || "none"}`,
        });
      } else {
        const [target] = await tx
          .select({
            role: users.role,
            factor: users.factor,
            verified: users.verified,
          })
          .from(users)
          .where(eq(users.id, r.id))
          .for("update");
        if (
          !target?.factor ||
          !target.verified ||
          target.role !== r.prior ||
          r.id === owner
        )
          return response(409);
        await tx.update(users).set({ role: r.role }).where(eq(users.id, r.id));
        await tx.delete(sessions).where(eq(sessions.user, r.id));
        await tx.insert(audit).values({
          user: owner,
          event: `Staff sessions revoked · ${r.id} · ${r.prior} → ${r.role}`,
        });
      }
      return response(204);
    });
  } catch {
    console.error(JSON.stringify({ event: "staff_update_failed" }));
    return response(503);
  }
}
