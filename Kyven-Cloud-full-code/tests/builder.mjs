import { chromium } from "playwright";
import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { Secret, TOTP } from "otpauth";
const host = process.env.TEST_ORIGIN;
assert.match(host ?? "", /^http:\/\/localhost:\d+$/);
const connection = new URL(process.env.DATABASE_URL);
assert.equal(connection.hostname, "127.0.0.1");
assert.match(connection.pathname, /^\/kyven_orders_qa_[a-z0-9_]+$/);
const sql = postgres(process.env.DATABASE_URL);
const old =
  await sql`select * from site_settings where key in('storefront','draft')`;
const [users] = await sql`select count(*) from users`;
const [products] = await sql`select count(*) from products`;
assert.equal(+users.count, 0);
assert.equal(+products.count, 0);
const browser = await chromium.launch(),
  page = await browser.newPage({
    baseURL: host,
    viewport: { width: 1440, height: 980 },
  });
page.setDefaultTimeout(16000);
page.on("dialog", (d) => d.accept());
const email = randomUUID() + "@example.test",
  password = randomUUID(),
  invite = randomBytes(32).toString("hex"),
  hash = createHmac("sha256", process.env.AUTH_SECRET)
    .update(invite)
    .digest("hex"),
  secret = new Secret({ size: 20 }),
  otp = new TOTP({ secret }),
  slug = randomUUID(),
  product = "Builder Fixture " + slug.slice(0, 6),
  draft = "Draft Only " + slug.slice(0, 6),
  payload = '<img src=x onerror="window.__kyvenXss=1">';
const post = (url, data) =>
  page.request.post(url, { headers: { origin: host }, data });
let fixtureId;
try {
  const [category] =
    await sql`select slug from categories where slug='minecraft' and published and not retired`;
  assert(category);
  const [row] =
    await sql`insert into products(category,name,slug,description,badge,image,featured,position,status,version) values(${category.slug},${product},${slug},'Real fixture stored in PostgreSQL','QA showcase','/artwork/minecraft.webp',true,2,'published',1) returning id`;
  fixtureId = row.id;
  const [plan] =
    await sql`insert into plans(product_id,name,specs,stock,position) values(${row.id},'Launch',${sql.json({ RAM: "4 GB", CPU: "2 cores" })},2,0) returning id`;
  const [sold] =
    await sql`insert into plans(product_id,name,specs,stock,position) values(${row.id},'Unavailable',${sql.json({ RAM: "8 GB" })},0,1) returning id`;
  await sql`insert into plan_prices(plan_id,currency,months,amount) values(${plan.id},'INR',1,3600),(${plan.id},'BDT',1,4250),(${sold.id},'INR',3,7000)`;
  await sql`insert into plan_features(plan_id,position,label) values(${plan.id},0,'Managed snapshots')`;
  const [unpublished] =
    await sql`insert into products(category,name,slug,description,badge,image,featured,position,status,version) values(${category.slug},${draft},${slug + "-draft"},'Must not display','','',false,3,'draft',1) returning id`;
  await sql`insert into plans(product_id,name,specs,stock,position) values(${unpublished.id},'Hidden',${sql.json({ RAM: "1 GB" })},1,0)`;
  await sql`insert into owner_invites(hash,expires) values(${hash},now()+interval '1 hour')`;
  const auth = {
    invite,
    email,
    password,
    secret: secret.base32,
    code: otp.generate({ timestamp: Date.now() - 30000 }),
  };
  assert.equal((await post("/api/setup", auth)).status(), 201);
  await page.goto("/login");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.fill("[name=code]", otp.generate());
  await page.click("form button");
  await page.waitForURL("**/account");
  await page.goto("/admin/website?tab=sections");
  await page.getByRole("heading", { name: "Page sections" }).waitFor();
  const list = page.locator(".inspector > .listedit");
  const rows = page.locator(".inspector > .listedit > details");
  async function addSection(kind, title, description) {
    await list.locator(":scope > .additem").click();
    const row = rows.last();
    await row.locator("summary").click();
    await row.locator("select").first().selectOption(kind);
    await row.getByLabel("Title", { exact: true }).fill(title);
    await row.getByLabel("Description", { exact: true }).fill(description);
    return row;
  }
  await addSection("products", "Database plans", "Published offers only");
  const banner = await addSection(
    "banner",
    "A database-backed banner",
    "This copy and its uploaded hero are publication-controlled.",
  );
  await banner.getByLabel("Show image", { exact: true }).check();
  const text = await addSection(
    "text",
    "Safe copy blocks",
    "Formatted as safe text; entered markup is never executed.",
  );
  await text
    .locator(".listedit")
    .getByRole("button", { name: "Add item" })
    .click();
  const copy = text.locator(".listedit details").last();
  await copy.locator("summary").click();
  await copy.getByLabel("Title", { exact: true }).fill("Editor-authored copy");
  await copy.getByLabel("Body", { exact: true }).fill(payload);
  await page.getByText("Save draft", { exact: true }).click();
  await page.getByText("Draft saved", { exact: true }).waitFor();
  const live = async () => page.request.get("/").then((r) => r.text());
  assert(!(await live()).includes("A database-backed banner"));
  const preview = page.frameLocator("iframe");
  await preview
    .getByRole("heading", { name: "A database-backed banner" })
    .waitFor();
  await preview.getByText(product, { exact: true }).waitFor();
  await preview.getByText("INR 36.00 / mo", { exact: true }).waitFor();
  await preview
    .locator("#products")
    .getByText("2 available", { exact: true })
    .waitFor();
  await preview
    .locator("#products")
    .getByText("Out of stock", { exact: true })
    .waitFor();
  await preview
    .getByText(draft, { exact: true })
    .count()
    .then((n) => assert.equal(n, 0));
  await preview.getByText(payload, { exact: true }).waitFor();
  assert.equal(await preview.locator('img[src="x"]').count(), 0);
  assert.equal(
    await preview.locator("body").evaluate(() => window.__kyvenXss),
    undefined,
  );
  await page.getByTitle("Mobile").click();
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 375, height: 812 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.screenshot({ path: "/tmp/builder-mobile.png" });
  await page.getByText("Publish", { exact: true }).click();
  await page.getByText("Published successfully", { exact: true }).waitFor();
  const output = await live();
  assert(output.includes("A database-backed banner"));
  assert(output.includes(product));
  assert(!output.includes(draft));
  await page.goto("/");
  await page
    .locator(".database-product")
    .filter({ hasText: product })
    .getByRole("button", { name: "View plans" })
    .click();
  await page
    .locator(".productdetail[open]")
    .getByText("Managed snapshots", { exact: false })
    .waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.goto("/admin/website?tab=sections");
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.getByRole("heading", { name: "Page sections" }).waitFor();
  console.log(
    "Visual builder: safe text, banner images, published database-backed product and plan cards, unpublished exclusion, inventory, currency display, live publication and 375px layout passed",
  );
} finally {
  await browser.close();
  await sql.begin(async (tx) => {
    if (fixtureId) {
      await tx`delete from plan_features where plan_id in(select id from plans where product_id=${fixtureId})`;
      await tx`delete from plan_prices where plan_id in(select id from plans where product_id=${fixtureId})`;
      await tx`delete from plans where product_id=${fixtureId}`;
      await tx`delete from products where id=${fixtureId}`;
      const ids =
        await tx`select id from products where slug=${slug + "-draft"}`;
      for (const x of ids) {
        await tx`delete from plans where product_id=${x.id}`;
        await tx`delete from products where id=${x.id}`;
      }
    }
    await tx`delete from owner_invites where hash=${hash}`;
    for (const t of [
      "site_revisions",
      "media_assets",
      "sessions",
      "audit_logs",
    ])
      await tx`delete from ${tx(t)} where user_id in(select id from users where email=${email})`;
    await tx`delete from users where email=${email}`;
    await tx`delete from site_settings where key in('draft','storefront')`;
    for (const x of old)
      await tx`insert into site_settings(key,value) values(${x.key},${tx.json(x.value)})`;
  });
  await sql.end();
}
