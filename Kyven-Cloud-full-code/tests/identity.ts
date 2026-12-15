import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { db, client } from "../lib/db";
import { issue, consume, changePassword } from "../lib/identity";
import { eq, sql } from "drizzle-orm";
import { users, tokens, audit, sessions } from "../lib/schema";
import { options, throttle } from "../lib/security";
async function run() {
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  const email = randomUUID() + "@example.test",
    original = randomUUID();
  const [u] = await db
    .insert(users)
    .values({
      email,
      name: "Transient test",
      digest: await hash(original, options),
    })
    .returning();
  try {
    let code = "";
    const capture = async (_to: string, _purpose: string, value: string) => {
      code = value;
    };
    await assert.rejects(
      issue(email, "verify", async () => {
        throw Error();
      }),
    );
    assert.equal(await db.$count(tokens, eq(tokens.user, u.id)), 0);
    await issue(email, "verify", capture);
    const [stored] = await db
      .select()
      .from(tokens)
      .where(eq(tokens.user, u.id));
    assert.notEqual(stored.hash, code);
    assert(!(await consume("reset", code, randomUUID())));
    assert(await consume("verify", code));
    assert(!(await consume("verify", code)));
    await issue(email, "reset", capture);
    await db
      .update(tokens)
      .set({ created: sql`now()-interval '16 minutes'` })
      .where(eq(tokens.user, u.id));
    assert(!(await consume("reset", code, randomUUID())));
    await issue(email, "reset", capture);
    const next = randomUUID();
    const results = await Promise.all([
      consume("reset", code, next),
      consume("reset", code, next),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const [updated] = await db.select().from(users).where(eq(users.id, u.id));
    assert(updated.verified);
    assert(await verify(updated.digest, next));
    const [s] = await db
      .insert(sessions)
      .values({
        user: u.id,
        expires: new Date(Date.now() + 60000),
        role: u.role,
      })
      .returning();
    assert(!(await changePassword(u.id, s.id, original, next)));
    assert(await changePassword(u.id, s.id, next, original));
    assert.equal(await db.$count(sessions, eq(sessions.user, u.id)), 0);
    assert(!(await throttle(email, 1)));
    assert(await throttle(email, 1));
    console.log(
      "PASS: identity service — delivery failure, HMAC storage, purpose, expiry, single use under concurrency, password change, revocation, throttling",
    );
  } finally {
    for (const t of [tokens, sessions, audit])
      await db.delete(t).where(eq(t.user, u.id));
    await db.delete(users).where(eq(users.id, u.id));
    await client.end();
  }
}
run().catch(() => {
  console.error("Identity checks failed");
  process.exit(1);
});
