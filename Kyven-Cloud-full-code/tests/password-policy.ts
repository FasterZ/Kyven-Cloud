import assert from "node:assert/strict";

async function run() {
  process.env.DATABASE_URL ??= "postgres://test:test@127.0.0.1:5432/test";

  const [{ credentials }, { password }] = await Promise.all([
    import("../lib/security"),
    import("../lib/identity"),
  ]);

  const valid = { email: "policy@example.test", password: "123456" };
  assert.equal(credentials.safeParse(valid).success, true);
  assert.equal(password.safeParse(valid.password).success, true);
  assert.equal(
    credentials.safeParse({ ...valid, password: "12345" }).success,
    false,
  );
  assert.equal(password.safeParse("12345").success, false);
  assert.equal(password.safeParse("x".repeat(128)).success, true);
  assert.equal(password.safeParse("x".repeat(129)).success, false);

  console.log("PASS: customer password policy — 6–128 characters");
}

run().catch(() => {
  console.error("Password-policy checks failed");
  process.exit(1);
});
