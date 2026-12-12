import { z } from "zod";
import { hash } from "@node-rs/argon2";
import { db } from "@/lib/db";
import { users, enrollment, audit } from "@/lib/schema";
import {
  credentials,
  sameOrigin,
  fingerprint,
  options,
  seal,
  step,
  throttle,
} from "@/lib/security";
import { and, eq, gt, sql } from "drizzle-orm";
const input = credentials.extend({
  invite: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{64}$/),
  secret: z.string().regex(/^[A-Z2-7]{32}$/),
  code: z.string().regex(/^\d{6}$/),
});
const status = (status: number) => new Response(null, { status });
export async function POST(req: Request) {
  if (!process.env.PREVIEW_HOST || !sameOrigin(req)) return status(403);
  if (await throttle("setup", 45)) return status(429);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const { invite, email, password, secret, code } = parsed.data;
  const match = and(
    eq(enrollment.hash, fingerprint(invite)),
    gt(enrollment.expires, new Date()),
  );
  if (!(await db.$count(enrollment, match))) return status(403);
  const factor = seal(email, secret),
    lastStep = step(email, factor, code);
  if (!lastStep) return status(400);
  const digest = await hash(password, options);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7814221)`);
    if (!(await tx.$count(enrollment, match))) return status(403);
    if (await tx.$count(users, eq(users.role, "Super Admin")))
      return status(409);
    const [u] = await tx
      .insert(users)
      .values({
        email,
        name: "Owner",
        digest,
        role: "Super Admin",
        factor,
        lastStep,
        verified: new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (!u) return status(409);
    await tx.delete(enrollment);
    await tx
      .insert(audit)
      .values({ user: u.id, event: "Preview owner enrolled by invitation" });
    return status(201);
  });
}
