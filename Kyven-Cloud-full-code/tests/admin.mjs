import { chromium } from "playwright";
import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Secret, TOTP } from "otpauth";
import { readFile } from "node:fs/promises";
const host = process.env.TEST_ORIGIN;
assert.match(host, /^http:\/\/localhost:\d+$/);
const dbUrl = new URL(process.env.DATABASE_URL);
assert.equal(dbUrl.hostname, "127.0.0.1");
assert.match(dbUrl.pathname, /^\/kyven_orders_qa_[a-z0-9_]+$/);
const sql = postgres(process.env.DATABASE_URL);
const browser = await chromium.launch(),
  page = await browser.newPage({
    baseURL: host,
    viewport: { width: 1440, height: 940 },
  });
const saved =
  await sql`select * from site_settings where key in ('storefront','draft')`;
const email = randomUUID() + "@example.test",
  password = randomUUID(),
  secret = new Secret({ size: 20 });
const token = new TOTP({ secret });
const errors = [];
page.on("pageerror", (err) => errors.push(`${err.name}: ${err.message}`));
page.on("dialog", (d) => d.accept());
page.setDefaultTimeout(9000);
const http = (path, data, method = "POST", origin = host) =>
  page.request.fetch(path, { method, data, headers: { origin } });
const checkWidth = async () =>
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
try {
  assert.equal((await page.request.get("/api/media")).status(), 403);
  assert.equal((await http("/api/media", {}, "PATCH")).status(), 403);
  execFileSync("node", ["--import", "tsx", "lib/owner.ts"], {
    env: {
      ...process.env,
      OWNER_EMAIL: email,
      OWNER_PASSWORD: password,
      OWNER_TOTP: secret.base32,
    },
  });
  const [user] = await sql`select * from users where email=${email}`;
  await page.goto("/login");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.fill("[name=code]", token.generate());
  await page.click("form button");
  await page.waitForURL("**/account");
  await page.goto("/admin");
  await page.getByText("Recent activity").waitFor();
  await checkWidth();
  await page.screenshot({ path: "/tmp/admin-desktop.png" });
  for (const route of ["customers", "analytics", "audit", "media"]) {
    await page.goto("/admin?view=" + route);
    await page.waitForSelector(".desk");
    await checkWidth();
    const html = await page.content();
    for (const s of [
      password,
      secret.base32,
      user.factor,
      user.digest,
      process.env.AUTH_SECRET,
      process.env.MFA_KEY,
    ])
      assert(!html.includes(s));
  }
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of [
    "overview",
    "customers",
    "analytics",
    "audit",
    "media",
  ]) {
    await page.goto("/admin?view=" + route);
    await checkWidth();
  }
  await page.click('[aria-label="Open sidebar"]');
  await page.locator(".rail").getByText("FAQ", { exact: true }).click();
  await page.waitForSelector(".inspector details[open]");
  await checkWidth();
  console.log("Protected admin and mobile navigation passed");
  await page.setViewportSize({ width: 1440, height: 940 });
  const file = await readFile("public/grass.webp");
  assert.equal(
    (await http("/api/media", file, "POST", "https://other.invalid")).status(),
    403,
  );
  const { url } = await (await http("/api/media?label=brand", file)).json();
  const id = url.split("/").pop();
  assert.equal(
    (await http("/api/media", { id, label: "favicon" }, "PATCH")).status(),
    204,
  );
  assert.equal(
    (await http("/api/media", { id, archived: true }, "PATCH")).status(),
    204,
  );
  assert.equal(
    (await (await page.request.get("/api/media?q=favicon")).json()).total,
    0,
  );
  assert.equal((await page.request.get(url)).status(), 200);
  assert.equal(
    (await http("/api/media", { id, archived: false }, "PATCH")).status(),
    204,
  );
  await page.goto("/admin/website?tab=branding");
  await page.getByText("Choose from library").nth(1).click();
  await page.locator("dialog[open]").getByText("Use image").first().click();
  await page.getByText("Page sections", { exact: true }).click();
  await page.locator(".inspector summary").first().click();
  await page.getByLabel("Mobile", { exact: true }).first().uncheck();
  await page.getByText("Save draft", { exact: true }).click();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await page.getByLabel("Preview page").selectOption("budget");
  await page
    .frameLocator("iframe")
    .getByRole("heading", { name: "Minecraft Budget" })
    .waitFor();
  await page.getByText("Publish", { exact: true }).click();
  await page.getByText("Published successfully").waitFor();
  await page.goto("/");
  assert.equal(
    await page.locator("link[rel=icon]").last().getAttribute("href"),
    url,
  );
  assert.equal(page.viewportSize().width, 1440);
  await page.locator("#features").waitFor({ state: "visible" });
  assert(await page.locator("#features").isVisible());
  await page.setViewportSize({ width: 390, height: 820 });
  assert(!(await page.locator("#features").isVisible()));
  await page.reload();
  assert(!(await page.locator("#features").isVisible()));
  const [live] =
    await sql`select value from site_settings where key='storefront'`;
  assert.equal(live.value.branding.favicon, url);
  assert.equal(live.value.sections[0].mobile, false);
  assert.deepEqual(errors, []);
  console.log(
    "Reusable images, CSRF, archive, restore, page preview, device visibility, favicon publication passed",
  );
} finally {
  await browser.close();
  await sql.begin(async (tx) => {
    for (const t of [
      "sessions",
      "site_revisions",
      "audit_logs",
      "media_assets",
    ])
      await tx`delete from ${tx(t)} where user_id in (select id from users where email=${email})`;
    await tx`delete from users where email=${email}`;
    await tx`delete from site_settings where key in ('draft','storefront')`;
    for (const x of saved)
      await tx`insert into site_settings(key,value) values (${x.key},${tx.json(x.value)})`;
  });
  await sql.end();
}
