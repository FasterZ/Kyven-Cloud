import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { hash, verify } from "@node-rs/argon2";
import { db } from "./db";
import { users, audit, tokens, sessions } from "./schema";
import { fingerprint, options } from "./security";
import { z } from "zod";
export const password = z.string().min(12).max(128);
export const challenge = z.enum(["verify", "reset"]);
type Purpose = z.infer<typeof challenge>;
export type Deliver = (
  to: string,
  purpose: Purpose,
  code: string,
) => Promise<void>;
// Each challenge is generated server-side. Only its HMAC is persisted.
export async function issue(email: string, purpose: Purpose, deliver: Deliver) {
  const code = randomBytes(24).toString("hex"),
    token = fingerprint(code);
  const user = await db.transaction(async (tx) => {
    const [u] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.email, email),
          eq(users.role, "Customer"),
          purpose === "verify" ? isNull(users.verified) : undefined,
        ),
      )
      .for("update");
    if (!u) return null;
    await tx
      .delete(tokens)
      .where(and(eq(tokens.user, u.id), eq(tokens.purpose, purpose)));
    await tx.insert(tokens).values({ user: u.id, hash: token, purpose });
    return u;
  });
  if (!user) return;
  try {
    await deliver(email, purpose, code);
  } catch {
    await db.delete(tokens).where(eq(tokens.hash, token));
    throw Error("Delivery unavailable");
  }
}
export async function consume(
  purpose: Purpose,
  code: string,
  newPassword?: string,
) {
  const digest =
    purpose === "reset"
      ? await hash(password.parse(newPassword), options)
      : undefined;
  const match = and(
    eq(tokens.hash, fingerprint(code)),
    eq(tokens.purpose, purpose),
    gt(tokens.created, sql`now()-interval '15 minutes'`),
  );
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select({ id: users.id })
      .from(users)
      .innerJoin(tokens, eq(tokens.user, users.id))
      .where(and(match, eq(users.role, "Customer")))
      .for("update", { of: users });
    if (!user) return false;
    const deleted = await tx
      .delete(tokens)
      .where(match)
      .returning({ user: tokens.user });
    if (!deleted.length) return false;
    await tx
      .update(users)
      .set({ verified: new Date(), digest })
      .where(eq(users.id, user.id));
    await tx.delete(tokens).where(eq(tokens.user, user.id));
    await tx.delete(sessions).where(eq(sessions.user, user.id));
    await tx.insert(audit).values({
      user: user.id,
      event: purpose === "reset" ? "Password reset" : "Email verified",
    });
    return true;
  });
}
export async function changePassword(
  id: string,
  sid: string,
  old: string,
  next: string,
) {
  const [u] = await db
    .select({ digest: users.digest })
    .from(users)
    .where(eq(users.id, id));
  if (!u || !(await verify(u.digest, old)) || old === next) return false;
  const digest = await hash(password.parse(next), options);
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, id), eq(users.digest, u.digest)))
      .for("update");
    if (!locked) return false;
    const [live] = await tx
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, sid),
          eq(sessions.user, id),
          gt(sessions.expires, new Date()),
        ),
      );
    if (!live) return false;
    await tx.update(users).set({ digest }).where(eq(users.id, id));
    await tx.delete(tokens).where(eq(tokens.user, id));
    await tx.delete(sessions).where(eq(sessions.user, id));
    await tx.insert(audit).values({ user: id, event: "Password changed" });
    return true;
  });
}
