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
const db = postgres(process.env.DATABASE_URL),
  browser = await chromium.launch(),
  page = await browser.newPage({
    baseURL: host,
    viewport: { width: 1366, height: 900 },
  });
page.setDefaultTimeout(12000);
page.on("dialog", (d) => d.accept());
const email = randomUUID() + "@example.test",
  password = randomUUID(),
  secret = new Secret({ size: 20 }),
  slug = randomUUID(),
  name = "QA " + slug.slice(0, 6);
const send = (data, origin = host) =>
  page.request.post("/api/catalog", { headers: { origin }, data });
const button = (name) => page.getByRole("button", { name, exact: true });
const fill = (label, value) =>
  page.getByLabel(label, { exact: true }).fill(value);
const publicHTML = async () => await (await page.request.get("/")).text();
const product = () =>
  page.locator(".productline").filter({ hasText: name }).first();
const checkWidth = async () =>
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
try {
  assert.equal((await send({})).status(), 403);
  execFileSync("node", ["--import", "tsx", "lib/owner.ts"], {
    env: {
      ...process.env,
      OWNER_EMAIL: email,
      OWNER_PASSWORD: password,
      OWNER_TOTP: secret.base32,
    },
  });
  await page.goto("/login");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.fill("[name=code]", new TOTP({ secret }).generate());
  await page.click("form button");
  await page.waitForURL("**/account");
  await page.goto("/admin?view=products");
  await button("New product").click();
  await fill("Product name", name);
  await fill("Slug", slug);
  await page.locator(".editgrid select").first().selectOption("minecraft");
  await fill("Plan name", "Starter");
  await fill("RAM", "4 GB");
  await fill("Stock", "2");
  await fill("Monthly BDT", "100.009");
  await button("Save product").click();
  await page.locator(".feedback").filter({ hasText: "decimal" }).waitFor();
  assert.equal((await db`select * from products where slug=${slug}`).length, 0);
  await fill("Monthly BDT", "100.09");
  await fill("Quarterly BDT", "290");
  await fill("Semiannual BDT", "550");
  await fill("Annual BDT", "1000");
  await fill("Monthly INR", "75.01");
  await page.screenshot({ path: "/tmp/product-screen.png" });
  await button("Save product").click();
  await product().waitFor();
  await page.reload();
  assert(!(await publicHTML()).includes(slug));
  const [x] =
    await db`select p.id,t.id as plan,r.amount from products p join plans t on t.product_id=p.id join plan_prices r on r.plan_id=t.id where p.slug=${slug} and currency='BDT' and months=1`;
  assert.equal(x.amount, 10009);
  await product().getByText("Publish", { exact: true }).click();
  await product().getByText("Unpublish").waitFor();
  await page.goto("/");
  await page.locator(".category").filter({ hasText: "Minecraft" }).click();
  await page.getByText(name, { exact: true }).waitFor();
  await page.getByLabel("Plan currency").selectOption("BDT");
  await page.getByText("BDT 100.09", { exact: true }).waitFor();
  await page.getByLabel("Billing period").selectOption("12");
  await page.getByText("BDT 1000.00", { exact: true }).waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await checkWidth();
  await page.goto("/admin?view=products");
  await checkWidth();
  await product().getByText("Edit", { exact: true }).click();
  await checkWidth();
  await fill("Monthly BDT", "119.99");
  await button("Save product").click();
  await product().waitFor();
  assert((await publicHTML()).includes("119.99"));
  await product().getByText("Duplicate", { exact: true }).click();
  await button("Save product").click();
  await page.getByText(name + " copy", { exact: true }).waitFor();
  assert(!(await publicHTML()).includes(slug + "-copy"));
  await product().getByText("Unpublish", { exact: true }).click();
  await product().getByText("Publish", { exact: true }).waitFor();
  assert(!(await publicHTML()).includes(slug));
  await product().getByText("Archive", { exact: true }).click();
  await product().getByText("Restore draft").waitFor();
  console.log(
    "Product lifecycle and integer prices across currencies, four billing periods, desktop and mobile passed",
  );
  const [row] = await db`select * from products where slug=${slug}`;
  delete row.created;
  const data = {
    ...row,
    plans: [
      {
        id: x.plan,
        name: "Starter",
        rates: { "BDT-1": "104.10" },
        specs: {},
        stock: 1,
        features: [],
      },
    ],
  };
  assert.equal((await send(data, "https://invalid.test")).status(), 403);
  const invalid = structuredClone(data);
  invalid.plans[0].id = randomUUID();
  assert.equal((await send(invalid)).status(), 409);
  assert.equal(
    (await db`select version from products where id=${row.id}`)[0].version,
    row.version,
  );
  const results = await Promise.all([send(data), send(data)]);
  assert.deepEqual(results.map((x) => x.status()).sort(), [200, 409]);
  const [user] = await db`select * from users where email=${email}`;
  const payload =
    (await page.content()) +
    (await results[0].text()) +
    (await results[1].text());
  for (const key of [
    user.digest,
    user.factor,
    password,
    secret.base32,
    process.env.AUTH_SECRET,
    process.env.MFA_KEY,
  ])
    assert(!payload.includes(key));
  await db`update users set role='Customer' where email=${email}`;
  assert.equal((await send(data)).status(), 403);
  console.log(
    "Rollback, stale write protection, cross-origin and role revocation checks passed",
  );
} finally {
  await browser.close();
  await db.begin(async (tx) => {
    for (const t of ["plan_prices", "plan_features"])
      await tx`delete from ${tx(t)} where plan_id in (select id from plans where product_id in(select id from products where slug in (${slug},${slug + "-copy"})))`;
    await tx`delete from plans where product_id in (select id from products where slug in (${slug},${slug + "-copy"}))`;
    await tx`delete from products where slug in (${slug},${slug + "-copy"})`;
    for (const t of ["sessions", "audit_logs"])
      await tx`delete from ${tx(t)} where user_id in (select id from users where email=${email})`;
    await tx`delete from users where email=${email}`;
  });
  await db.end();
}
