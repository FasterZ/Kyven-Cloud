import { chromium } from "playwright";
import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Secret, TOTP } from "otpauth";
const host = process.env.TEST_ORIGIN;
assert.match(host, /^http:\/\/localhost:\d+$/);
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/kyven_orders_qa_[a-z0-9_]+$/);
const db = postgres(process.env.DATABASE_URL);
const [accounts] = await db`select count(*) from users`;
assert.equal(+accounts.count, 0);
const original = await db`select action from permissions where role='Admin'`;
const prior = original.map((x) => x.action);
const browser = await chromium.launch();
const email = randomUUID() + "@example.test",
  staff = "s" + email,
  password = randomUUID();
const owner = await browser.newPage({
    baseURL: host,
    viewport: { width: 1440, height: 910 },
  }),
  admin = await browser.newPage({ baseURL: host });
const post = (p, body) =>
  p.request.post("/api/staff", { headers: { origin: host }, data: body });
const request = {
  action: "grants",
  role: "Admin",
  prior,
  selected: prior.filter((a) => a !== "catalog.edit"),
};
const secret = new Secret({ size: 20 }),
  otp = new TOTP({ secret });
const codes = [];
async function login(page, id, factor) {
  execFileSync("node", ["--import", "tsx", "lib/owner.ts"], {
    env: {
      ...process.env,
      OWNER_EMAIL: id,
      OWNER_PASSWORD: password,
      OWNER_TOTP: factor.base32,
    },
  });
  if (id === staff) await db`update users set role='Admin' where email=${id}`;
  await page.goto("/login");
  await page.fill("[name=email]", id);
  await page.fill("[name=password]", password);
  const code = new TOTP({ secret: factor }).generate({
    timestamp: Date.now() - 30000,
  });
  codes.push(code);
  await page.fill("[name=code]", code);
  await page.click("form button");
  await page.waitForURL("**/account");
}
try {
  assert.equal((await post(admin, {})).status(), 403);
  await login(admin, staff, new Secret({ size: 20 }));
  await login(owner, email, secret);
  await owner.goto("/admin?view=staff");
  await owner.getByText("Role permissions").waitFor();
  await owner.setViewportSize({ width: 375, height: 812 });
  assert(
    await owner.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  const code = otp.generate();
  codes.push(code);
  const change = { password, code, request };
  assert.equal((await post(admin, change)).status(), 403);
  assert.equal(
    (await post(owner, { ...change, password: randomUUID() })).status(),
    403,
  );
  assert.equal(
    (await post(owner, { ...change, code: codes[1] })).status(),
    403,
  );
  assert.equal(
    (
      await post(owner, {
        ...change,
        request: { ...request, role: "Super Admin" },
      })
    ).status(),
    400,
  );
  assert.equal((await admin.request.get("/api/admin")).status(), 200);
  owner.on("dialog", (d) => d.accept());
  await owner.locator('[value="catalog.edit"]').uncheck();
  await owner.fill("[name=password]", password);
  await owner.fill("[name=code]", code);
  await owner.getByText("Save permissions", { exact: true }).click();
  await owner.getByText(/Affected sessions have been revoked/).waitFor();
  assert.equal((await post(owner, change)).status(), 403);
  assert.equal((await admin.request.get("/api/admin")).status(), 403);
  execFileSync("node", ["--import", "tsx", "lib/seed.ts"]);
  assert.equal(
    (
      await db`select * from permissions where role='Admin' and action='catalog.edit'`
    ).length,
    0,
  );
  const audit = await db`select event from audit_logs`;
  assert(audit.some((a) => a.event.startsWith("Permissions · Admin")));
  const payload = JSON.stringify(audit) + (await owner.content());
  for (const s of [
    secret.base32,
    password,
    process.env.AUTH_SECRET,
    process.env.MFA_KEY,
  ])
    assert(!payload.includes(s));
  console.log(
    "Staff: owner-only access, mobile layout, password, fresh MFA, replay, session invalidation, grant persistence after seed and sampled redaction passed",
  );
} finally {
  await browser.close();
  await db.begin(async (tx) => {
    await tx`delete from permissions where role='Admin'`;
    for (const a of prior)
      await tx`insert into permissions(role,action) values('Admin',${a})`;
    for (const t of ["sessions", "audit_logs"])
      await tx`delete from ${tx(t)} where user_id in (select id from users where email in (${email},${staff}))`;
    await tx`delete from users where email in (${email},${staff})`;
  });
  await db.end();
}
