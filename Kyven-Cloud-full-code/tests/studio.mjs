import { chromium } from "playwright";
import postgres from "postgres";
import { TOTP, Secret } from "otpauth";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
const host = process.env.TEST_ORIGIN;
assert.match(host ?? "", /^http:\/\/localhost:\d+$/);
assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
const sql = postgres(process.env.DATABASE_URL);
const old =
  await sql`select * from site_settings where key in ('draft','storefront')`;
const [count] = await sql`select count(*) from users where role='Super Admin'`;
assert.equal(+count.count, 0);
assert.equal((await sql`select * from owner_invites`).length, 0);
const browser = await chromium.launch(),
  page = await browser.newPage({
    baseURL: host,
    viewport: { width: 1440, height: 980 },
  });
page.setDefaultTimeout(22000);
page.on("dialog", (dlg) => dlg.accept());
page.on("pageerror", (e) => console.log("Browser error", e.name));
const email = randomUUID() + "@example.test",
  password = randomUUID();
const invite = randomBytes(32).toString("hex");
const hash = createHmac("sha256", process.env.AUTH_SECRET)
  .update(invite)
  .digest("hex");
const secret = new Secret({ size: 20 }),
  otp = new TOTP({ secret });
const post = (url, data) =>
  page.request.post(url, { headers: { origin: host }, data });
try {
  await page.goto("/setup");
  await page.getByText("Set up authenticator").click();
  await page.waitForSelector("form svg");
  await page.goto("/p/budget");
  await page.getByText("Minecraft Budget", { exact: true }).first().waitFor();
  await page.goto("/p/not-here");
  await page.getByText("404", { exact: true }).waitFor();
  await page.goto("/");
  await page.waitForTimeout(900);
  await page.screenshot({ path: "/tmp/front.png" });
  await page.locator(".desktopMenus button").nth(2).hover();
  await page.locator(".desktopMenus .fly a").first().click();
  await page.waitForSelector("dialog.productdetail[open]");
  await page.keyboard.press("Escape");
  await page.locator(".theme").click();
  assert(await page.locator(".day").count());
  await page.locator(".cur").click();
  await page.getByText("$ USD", { exact: true }).first().click();
  await page.fill(".filters input", "discord");
  assert.equal(await page.locator(".category").count(), 1);
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/");
  await page.getByLabel("Open menu").click();
  await page.locator(".side .grouping button").nth(2).click();
  await page.screenshot({ path: "/tmp/side.png" });
  await page.locator(".side .fly a").first().click();
  await page.waitForSelector("dialog.productdetail[open]");
  await page.keyboard.press("Escape");
  console.log("Navigation, mobile sidebar, search, theme, currency passed");
  assert.equal((await post("/api/website", {})).status(), 403);
  assert.equal((await post("/api/media", {})).status(), 403);
  await sql`insert into owner_invites (hash,expires) values (${hash},now()+interval '1 hour')`;
  const setup = {
    invite,
    email,
    password,
    secret: secret.base32,
    code: otp.generate({ timestamp: Date.now() - 30000 }),
  };
  assert.equal((await post("/api/setup", setup)).status(), 201);
  assert.equal((await post("/api/setup", setup)).status(), 403);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/login");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.fill("[name=code]", otp.generate());
  await page.click("form button");
  await page.waitForURL("**/account");
  await page.getByText("Edit website").click();
  await page.waitForURL("**/admin/website");
  await page.getByLabel("Heading", { exact: true }).fill("Testing draft");
  await page.getByText("Menus & sidebar").click();
  await page.locator(".inspector summary").first().click();
  await page.locator(".inspector input").first().fill("Game menu");
  await page.getByText("Custom pages").click();
  await page.locator(".inspector summary").first().click();
  await page.getByLabel("Title", { exact: true }).first().fill("Sample Budget");
  await page.getByText("Save draft", { exact: true }).click();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  assert(
    !(await (await page.request.get("/")).text()).includes("Testing draft"),
  );
  await page
    .frameLocator("iframe")
    .locator("h1")
    .filter({ hasText: "Testing draft" })
    .waitFor();
  await page
    .frameLocator("iframe")
    .locator(".desktopMenus")
    .getByText("Game menu", { exact: true })
    .waitFor();
  await page.screenshot({ path: "/tmp/studio.png" });
  await page.getByText("Publish", { exact: true }).click();
  await page.getByText("Published successfully").waitFor();
  assert(
    (await (await page.request.get("/")).text()).includes("Testing draft"),
  );
  assert(
    (await (await page.request.get("/p/budget")).text()).includes(
      "Sample Budget",
    ),
  );
  await page.reload();
  await page.getByText("Version history").click();
  await page
    .getByText(/Restore draft/)
    .first()
    .click();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  await page.getByText("Publish", { exact: true }).click();
  await page.getByText("Published successfully").waitFor();
  assert(
    !(await (await page.request.get("/")).text()).includes("Testing draft"),
  );
  const uploaded = await post(
    "/api/media",
    await readFile("public/grass.webp"),
  );
  assert.equal(uploaded.status(), 200);
  assert.equal(
    (await page.request.get((await uploaded.json()).url)).headers()[
      "content-type"
    ],
    "image/webp",
  );
  assert.equal((await post("/api/media", "not an image")).status(), 400);
  console.log(
    "Owner enrollment, replay denial, CMS permissions, draft isolation, publish, restore, media passed",
  );
} finally {
  await browser.close();
  await sql.begin(async (tx) => {
    await tx`delete from owner_invites where hash=${hash}`;
    for (const t of [
      "site_revisions",
      "media_assets",
      "sessions",
      "audit_logs",
    ])
      await tx`delete from ${tx(t)} where user_id in (select id from users where email=${email})`;
    await tx`delete from users where email=${email}`;
    await tx`delete from site_settings where key in ('draft','storefront')`;
    for (const x of old)
      await tx`insert into site_settings (key,value) values (${x.key},${tx.json(x.value)})`;
  });
  await sql.end();
}
