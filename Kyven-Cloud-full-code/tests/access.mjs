import { chromium } from "playwright";
import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Secret, TOTP } from "otpauth";
const host = process.env.TEST_ORIGIN;
assert.match(host ?? "", /^http:\/\/localhost:\d+$/);
assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
const sql = postgres(process.env.DATABASE_URL),
  browser = await chromium.launch(),
  page = await browser.newPage({
    baseURL: host,
    viewport: { width: 1440, height: 960 },
  });
const email = randomUUID() + "@example.test",
  owner = "o" + email,
  password = randomUUID(),
  secret = new Secret({ size: 20 }),
  totp = new TOTP({ secret });
page.setDefaultTimeout(20000);
page.on("response", (r) => {
  if (r.url().includes("/api/"))
    console.log(r.status(), new URL(r.url()).pathname);
});
const fill = async (email, code = "") => {
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  if (code) await page.fill("[name=code]", code);
  await page.click("form button");
};
const status = async (url) => (await page.request.get(url)).status();
try {
  assert.equal(await status("/api/admin"), 403);
  assert.equal(
    (
      await page.request.post("/api/register", {
        headers: { origin: "https://invalid.test" },
      })
    ).status(),
    403,
  );
  await page.goto("/");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/desktop.png" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: "/tmp/mobile.png" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.click(".category");
  await page.waitForSelector("dialog[open]");
  await page.keyboard.press("Escape");
  console.log("public desktop/mobile and anonymous guards passed");
  assert.equal(
    (
      await page.request.post("/api/identity", {
        headers: { origin: host },
        data: { action: "request", email, purpose: "reset" },
      })
    ).status(),
    503,
  );
  await page.goto("/register");
  await page.fill("[name=name]", "Browser Test");
  await page.route(
    "**/api/register",
    async (route) => {
      await new Promise((r) => setTimeout(r, 500));
      await route.continue();
    },
    { times: 1 },
  );
  await fill(email);
  await page.getByText("Please wait…").waitFor();
  await page.waitForURL("**/account");
  assert.equal(await status("/api/admin"), 403);
  assert.equal((await page.request.post("/api/website",{headers:{origin:host},data:{}})).status(),403);
  await page.check("[value=Minecraft]");
  await page.getByText("Save interests").click();
  await page.getByText("Preferences saved.").waitFor();
  await page.reload();
  assert(await page.isChecked("[value=Minecraft]"));
  const [u] = await sql`select * from users where email=${email}`;
  assert(u.digest.startsWith("$argon2id$"));
  assert.equal(u.role, "Customer");
  assert.equal(
    (await sql`select * from interests where user_id=${u.id}`).length,
    1,
  );
  console.log("registration, hashing, persistence, customer denial passed");
  await page.getByText("Sign out").click();
  await page.waitForURL(host + "/");
  assert.equal(
    (await sql`select * from sessions where user_id=${u.id}`).length,
    0,
  );
  execFileSync("node", ["--import", "tsx", "lib/owner.ts"], {
    env: {
      ...process.env,
      OWNER_TOTP: secret.base32,
      OWNER_PASSWORD: password,
      OWNER_EMAIL: owner,
    },
  });
  await page.goto("/login");
  await fill(owner);
  await page.waitForSelector("[role=alert]");
  assert.equal(await status("/api/admin"), 403);
  const code = totp.generate();
  await fill(owner, code);
  await page.waitForURL("**/account");
  assert.equal(await status("/api/admin"), 200);
  await page.goto("/admin");
  await page.getByText(email, { exact: true }).waitFor();
  const [o] = await sql`select * from users where email=${owner}`;
  assert.notEqual(o.factor, secret.base32);
  const payload =
    (await page.content()) +
    (await (await page.request.get("/api/auth/session")).text()) +
    (await (await page.request.get("/api/admin")).text());
  for (const s of [
    secret.base32,
    password,
    o.digest,
    o.factor,
    process.env.MFA_KEY,
    process.env.AUTH_SECRET,
  ])
    assert(!payload.includes(s));
  await page.getByText("Sign out").click();
  await page.waitForURL(host + "/");
  await page.goto("/login");
  await fill(owner, code);
  await page.waitForSelector("[role=alert]");
  assert.equal(await status("/api/admin"), 403);
  console.log(
    "logout revocation, MFA enforcement, admin access, sampled response secrecy and replay denial passed",
  );
} catch (e) {
  console.log(
    page.url(),
    (await page.locator("[role=alert]").allTextContents()).slice(0, 1),
  );
  throw e;
} finally {
  await browser.close();
  await sql.begin(async (tx) => {
    for (const table of ["interests", "audit_logs", "sessions", "tokens"])
      await tx`delete from ${tx(table)} where user_id in (select id from users where email in (${email},${owner}))`;
    await tx`delete from users where email in (${email},${owner})`;
  });
  await sql.end();
}
