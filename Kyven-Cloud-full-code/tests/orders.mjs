import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import postgres from "postgres";
import { Secret, TOTP } from "otpauth";
import { execFileSync } from "node:child_process";
import { readFile, unlink } from "node:fs/promises";

const host = process.env.TEST_ORIGIN;
assert.match(host ?? "", /^http:\/\/localhost:\d+$/);
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/kyven_orders_qa_[a-z0-9_]+$/);
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 2 });
const browser = await chromium.launch();
const newPage = async (viewport = { width: 1366, height: 900 }) =>
  browser.newPage({ baseURL: host, viewport });
const goto = (page, path) =>
  page.goto(path, { waitUntil: "commit", timeout: 60_000 });
const customerA = {
  email: `${randomUUID()}@example.test`,
  name: "QA Customer Alpha",
  password: `QA!${randomUUID()}Aa9`,
};
const customerB = {
  email: `${randomUUID()}@example.test`,
  name: "QA Customer Beta",
  password: `QA!${randomUUID()}Aa9`,
};
const owner = {
  email: `${randomUUID()}@example.test`,
  password: `QA!${randomUUID()}Aa9`,
  secret: new Secret({ size: 20 }).base32,
};
const staff = {
  billingManager: {
    email: `${randomUUID()}@example.test`,
    password: `QA!${randomUUID()}Aa9`,
    secret: new Secret({ size: 20 }).base32,
    role: "Billing Manager",
  },
  supportStaff: {
    email: `${randomUUID()}@example.test`,
    password: `QA!${randomUUID()}Aa9`,
    secret: new Secret({ size: 20 }).base32,
    role: "Support Staff",
  },
  contentManager: {
    email: `${randomUUID()}@example.test`,
    password: `QA!${randomUUID()}Aa9`,
    secret: new Secret({ size: 20 }).base32,
    role: "Content Manager",
  },
};
const errors = [];
const checkWidth = async (page) => {
  await page.evaluate(async () => {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  const size = await page.evaluate(() => {
    const offenders = [...document.querySelectorAll("body *")]
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          className: typeof node.className === "string" ? node.className : "",
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          text: (node.textContent ?? "").trim().slice(0, 50),
        };
      })
      .filter((node) => node.right > innerWidth + 2)
      .slice(0, 6);
    const scrollers = [...document.querySelectorAll("body *")]
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          className: typeof node.className === "string" ? node.className : "",
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          client: node.clientWidth,
          scroll: node.scrollWidth,
          overflowX: getComputedStyle(node).overflowX,
          text: (node.textContent ?? "").trim().slice(0, 50),
        };
      })
      .filter((node) => node.scroll > node.client + 2)
      .sort((a, b) => b.scroll - b.client - (a.scroll - a.client))
      .slice(0, 8);
    return {
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
      body: document.body.scrollWidth,
      offenders,
      scrollers,
    };
  });
  assert(
    size.document <= size.viewport + 1,
    `horizontal overflow: ${JSON.stringify(size)}`,
  );
};
const register = async (page, account) => {
  const response = await page.request.post("/api/register", {
    headers: { origin: host },
    data: {
      name: account.name,
      email: account.email,
      password: account.password,
    },
  });
  assert.equal(response.status(), 201, "QA customer registration must succeed");
};
const signIn = async (page, account, staff = false) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.locator("input[name=email]").fill(account.email);
  await page.locator("input[name=password]").fill(account.password);
  if (staff) {
    const secret = Secret.fromBase32(account.secret);
    await page
      .locator("input[name=code]")
      .fill(new TOTP({ secret }).generate());
  }
  let credentialStatus = 0;
  const capture = (response) => {
    if (response.url().includes("/api/auth/callback/credentials"))
      credentialStatus = response.status();
  };
  page.on("response", capture);
  await page.locator("form button").click();
  try {
    await page.waitForURL("**/account", { timeout: 20_000 });
  } catch {
    const failure = await page
      .getByRole("alert")
      .textContent()
      .catch(() => "no visible auth message");
    const path = new URL(page.url()).pathname;
    const body = (await page.locator("body").innerText())
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g, "[email]")
      .slice(0, 220);
    throw new Error(
      `QA sign-in did not complete: status=${credentialStatus}, path=${path}, message=${failure}, page=${body}`,
    );
  } finally {
    page.off("response", capture);
  }
};
const postJson = (page, path, data, origin = host) =>
  page.request.post(path, {
    headers: { origin, "Content-Type": "application/json" },
    data,
  });
const patchJson = (page, path, data, origin = host) =>
  page.request.fetch(path, {
    method: "PATCH",
    headers: { origin, "Content-Type": "application/json" },
    data,
  });
let pages = [];
try {
  const anon = await newPage();
  const pageA = await newPage();
  const pageB = await newPage();
  pages.push(anon, pageA, pageB);
  for (const page of pages) {
    page.on("pageerror", (error) =>
      errors.push(`${error.name}: ${error.message}`),
    );
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(`console: ${message.text()}`);
    });
    page.on("requestfailed", (request) =>
      errors.push(
        `request failed: ${request.url()} · ${request.failure()?.errorText}`,
      ),
    );
  }
  for (const page of pages) {
    page.setDefaultTimeout(20_000);
    page.setDefaultNavigationTimeout(60_000);
  }

  await register(pageA, customerA);
  await register(pageB, customerB);
  execFileSync("node", ["--import", "tsx", "lib/owner.ts"], {
    env: {
      ...process.env,
      OWNER_EMAIL: owner.email,
      OWNER_PASSWORD: owner.password,
      OWNER_TOTP: owner.secret,
    },
    stdio: "pipe",
  });
  for (const member of Object.values(staff)) {
    execFileSync("node", ["--import", "tsx", "lib/owner.ts"], {
      env: {
        ...process.env,
        OWNER_EMAIL: member.email,
        OWNER_PASSWORD: member.password,
        OWNER_TOTP: member.secret,
      },
      stdio: "pipe",
    });
    await sql`update users set role=${member.role} where email=${member.email}`;
  }
  await sql`insert into permissions (role,action) values
    ('Billing Manager','overview'),('Billing Manager','accounts.read'),
    ('Billing Manager','orders.read'),('Billing Manager','orders.manage'),
    ('Billing Manager','invoices.read'),('Billing Manager','invoices.manage'),
    ('Support Staff','orders.read') on conflict do nothing`;
  await signIn(pageA, customerA);
  await signIn(pageB, customerB);

  const profileWrongOrigin = await patchJson(
    pageA,
    "/api/account/profile",
    { name: "Attacker name", version: 1 },
    "https://invalid.example",
  );
  assert.equal(profileWrongOrigin.status(), 403);
  const profileMassAssignment = await patchJson(pageA, "/api/account/profile", {
    name: "QA Escalated Name",
    version: 1,
    role: "Super Admin",
    customerId: randomUUID(),
  });
  assert.equal(profileMassAssignment.status(), 400);
  const profileSave = await patchJson(pageA, "/api/account/profile", {
    name: "QA Customer Alpha Updated",
    version: 1,
  });
  assert.equal(profileSave.status(), 200);
  assert.deepEqual(await profileSave.json(), {
    kind: "saved",
    name: "QA Customer Alpha Updated",
    version: 2,
  });
  const profileStale = await patchJson(pageA, "/api/account/profile", {
    name: "Stale edit",
    version: 1,
  });
  assert.equal(profileStale.status(), 409);
  const profileRow =
    await sql`select name,role,profile_version from users where email=${customerA.email}`;
  assert.equal(profileRow[0].name, "QA Customer Alpha Updated");
  assert.equal(profileRow[0].role, "Customer");
  assert.equal(profileRow[0].profile_version, 2);

  execFileSync("node", ["--import", "tsx", "tests/orders-domain.ts"], {
    env: {
      ...process.env,
      ORDER_TEST_CUSTOMER_A_EMAIL: customerA.email,
      ORDER_TEST_CUSTOMER_B_EMAIL: customerB.email,
    },
    stdio: "pipe",
  });
  const fixture = JSON.parse(
    await readFile("/tmp/kyven-orders-fixture.json", "utf8"),
  );
  const firstOrder = fixture.orders[0];
  const firstInvoice = fixture.orders[0];

  const [noAuthOrders, noAuthAdmin] = await Promise.all([
    anon.request.get("/api/account/orders"),
    anon.request.get("/api/admin/orders"),
  ]);
  assert.equal(noAuthOrders.status(), 401);
  assert.equal(noAuthAdmin.status(), 403);
  assert.equal(
    (
      await anon.request.post("/api/orders", {
        headers: { origin: host },
        data: {},
      })
    ).status(),
    404,
  );
  assert.equal(
    (
      await anon.request.post("/api/payments", {
        headers: { origin: host },
        data: {},
      })
    ).status(),
    404,
  );
  await anon.close();
  const ownOrdersResponse = await pageA.request.get("/api/account/orders");
  assert.equal(ownOrdersResponse.status(), 200);
  assert.match(
    ownOrdersResponse.headers()["cache-control"],
    /private.*no-store/i,
  );
  const ownOrders = (await ownOrdersResponse.json()).orders;
  assert(
    ownOrders.some((order) => order.orderNumber === firstOrder.orderNumber),
  );
  const otherOrders = (
    await (await pageB.request.get("/api/account/orders")).json()
  ).orders;
  assert.equal(otherOrders.length, 0);
  assert.equal(
    (
      await pageB.request.get(
        `/api/account/orders/${encodeURIComponent(firstOrder.orderNumber)}`,
      )
    ).status(),
    404,
  );
  assert.equal(
    (
      await pageB.request.get(
        `/api/account/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`,
      )
    ).status(),
    404,
  );
  await pageB.close();
  assert.equal(
    (
      await pageA.request.get(
        `/api/account/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`,
      )
    ).status(),
    200,
  );
  assert.equal(
    (
      await postJson(
        pageA,
        `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}/status`,
        { status: "cancelled", version: 1 },
      )
    ).status(),
    403,
  );

  const manager = await newPage();
  const support = await newPage();
  const contentManager = await newPage();
  const ownerPage = await newPage();
  pages.push(manager, support, contentManager, ownerPage);
  for (const page of [manager, support, contentManager, ownerPage]) {
    page.setDefaultTimeout(20_000);
    page.setDefaultNavigationTimeout(60_000);
    page.on("pageerror", (error) =>
      errors.push(`${error.name}: ${error.message}`),
    );
  }
  await signIn(manager, staff.billingManager, true);
  await signIn(support, staff.supportStaff, true);
  await signIn(contentManager, staff.contentManager, true);
  await signIn(ownerPage, owner, true);

  const supportListResponse = await support.request.get(
    `/api/admin/orders?q=${encodeURIComponent(firstOrder.orderNumber)}`,
  );
  assert.equal(supportListResponse.status(), 200);
  const supportList = await supportListResponse.json();
  assert.equal(supportList.rows.length, 1);
  assert.equal(supportList.rows[0].customerName, null);
  assert.equal(supportList.rows[0].customerEmail, null);
  assert.equal(
    (
      await support.request.get(
        `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}`,
      )
    ).status(),
    200,
  );
  assert.equal(
    (
      await support.request.get(
        `/api/admin/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`,
      )
    ).status(),
    403,
  );
  assert.equal(
    (
      await postJson(
        support,
        `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}/status`,
        { status: "cancelled", version: 1 },
      )
    ).status(),
    403,
  );
  const supportDetail = await (
    await support.request.get(
      `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}`,
    )
  ).json();
  assert.equal(supportDetail.order.customerName, null);
  assert.equal(supportDetail.order.customerEmail, null);
  await support.close();
  assert.equal(
    (await contentManager.request.get("/api/admin/orders")).status(),
    403,
  );
  assert.equal(
    (await ownerPage.request.get("/api/admin/orders")).status(),
    200,
  );
  assert.equal(
    (await ownerPage.request.get("/api/admin/invoices")).status(),
    200,
  );
  await Promise.all([contentManager.close(), ownerPage.close()]);

  await goto(
    manager,
    `/admin?view=orders&q=${encodeURIComponent(firstOrder.orderNumber)}&status=draft`,
  );
  await manager
    .getByText(firstOrder.orderNumber, { exact: false })
    .first()
    .waitFor();
  await checkWidth(manager);
  assert(await manager.getByText(customerA.email, { exact: false }).count());
  await goto(
    manager,
    `/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}`,
  );
  await manager.getByText("Order audit history").waitFor();
  await manager.getByText("Draft order created").waitFor();
  await manager.getByText("QA Snapshot Product").waitFor();
  await manager.getByText("QA Starter Plan").waitFor();
  await checkWidth(manager);

  const noOriginWrite = await postJson(
    manager,
    `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}/status`,
    { status: "pending_review", version: 1 },
    "https://invalid.example",
  );
  assert.equal(noOriginWrite.status(), 403);
  const orderMassAssignment = await postJson(
    manager,
    `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}/status`,
    {
      status: "pending_review",
      version: 1,
      customerId: randomUUID(),
      totalMinor: 1,
    },
  );
  assert.equal(orderMassAssignment.status(), 400);
  const statusPath = `/api/admin/orders/${encodeURIComponent(firstOrder.orderNumber)}/status`;
  const statusRace = await Promise.all([
    postJson(manager, statusPath, { status: "pending_review", version: 1 }),
    postJson(manager, statusPath, { status: "cancelled", version: 1 }),
  ]);
  assert.deepEqual(
    statusRace.map((response) => response.status()).sort(),
    [200, 409],
  );
  const [savedOrder] =
    await sql`select status,version from orders where order_number=${firstOrder.orderNumber}`;
  assert.equal(savedOrder.version, 2);
  assert(["pending_review", "cancelled"].includes(savedOrder.status));
  const [orderEventCount] =
    await sql`select count(*)::int as n from order_events where order_id=(select id from orders where order_number=${firstOrder.orderNumber})`;
  assert.equal(orderEventCount.n, 2);
  const staleOrder = await postJson(manager, statusPath, {
    status: "cancelled",
    version: 1,
  });
  assert.equal(staleOrder.status(), 409);

  await goto(
    manager,
    `/admin?view=invoices&q=${encodeURIComponent(firstInvoice.invoiceNumber)}&status=draft`,
  );
  await manager
    .getByText(firstInvoice.invoiceNumber, { exact: false })
    .first()
    .waitFor();
  await manager.getByText(firstOrder.orderNumber, { exact: false }).waitFor();
  await checkWidth(manager);
  await goto(
    manager,
    `/admin/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`,
  );
  await manager.getByText("Invoice audit history").waitFor();
  await manager.getByText("Draft invoice created").waitFor();
  await manager.getByText(customerA.email, { exact: false }).waitFor();
  const invoiceStatusPath = `/api/admin/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}/status`;
  const invoiceWrongOrigin = await postJson(
    manager,
    invoiceStatusPath,
    { status: "issued", version: 1 },
    "https://invalid.example",
  );
  assert.equal(invoiceWrongOrigin.status(), 403);
  const invoiceMassAssignment = await postJson(manager, invoiceStatusPath, {
    status: "issued",
    version: 1,
    totalMinor: 1,
  });
  assert.equal(invoiceMassAssignment.status(), 400);
  const unknownPaymentState = await postJson(manager, invoiceStatusPath, {
    status: "paid",
    version: 1,
  });
  assert.equal(unknownPaymentState.status(), 400);
  const dueDate = new Date(Date.now() + 10 * 86400000)
    .toISOString()
    .slice(0, 10);
  const issue = await postJson(manager, invoiceStatusPath, {
    status: "issued",
    version: 1,
    dueDate,
  });
  assert.equal(issue.status(), 200);
  assert.equal((await issue.json()).status, "issued");
  const [issuedInvoice] =
    await sql`select status,version,issue_date,due_date,total_minor from invoices where invoice_number=${firstInvoice.invoiceNumber}`;
  assert.equal(issuedInvoice.status, "issued");
  assert.equal(issuedInvoice.version, 2);
  assert(issuedInvoice.issue_date);
  assert.equal(issuedInvoice.due_date.toISOString().slice(0, 10), dueDate);
  assert.equal(Number(issuedInvoice.total_minor), 25018);
  const earlyOverdue = await postJson(manager, invoiceStatusPath, {
    status: "overdue",
    version: 2,
  });
  assert.equal(earlyOverdue.status(), 409);
  const staleInvoice = await postJson(manager, invoiceStatusPath, {
    status: "void",
    version: 1,
  });
  assert.equal(staleInvoice.status(), 409);
  assert.equal(
    (
      await postJson(pageA, invoiceStatusPath, { status: "void", version: 2 })
    ).status(),
    403,
  );
  const [invoiceEventCount] =
    await sql`select count(*)::int as n from invoice_events where invoice_id=(select id from invoices where invoice_number=${firstInvoice.invoiceNumber})`;
  assert.equal(invoiceEventCount.n, 2);

  const secondInvoice = fixture.orders[1].invoiceNumber;
  const secondInvoicePath = `/api/admin/invoices/${encodeURIComponent(secondInvoice)}/status`;
  assert.equal(
    (
      await postJson(manager, secondInvoicePath, {
        status: "issued",
        version: 1,
      })
    ).status(),
    200,
  );
  assert.equal(
    (
      await postJson(manager, secondInvoicePath, { status: "void", version: 2 })
    ).status(),
    200,
  );
  const [voided] =
    await sql`select status,voided_at,version,total_minor from invoices where invoice_number=${secondInvoice}`;
  assert.equal(voided.status, "void");
  assert(voided.voided_at);
  assert.equal(voided.version, 3);

  const billingInvoiceDetail = await manager.request.get(
    `/api/admin/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`,
  );
  assert.equal(billingInvoiceDetail.status(), 200);
  const invoiceDetailData = (await billingInvoiceDetail.json()).invoice;
  assert.equal(invoiceDetailData.customerEmail, customerA.email);
  assert.equal(invoiceDetailData.totalMinor, 25018);
  await manager.close();

  assert.equal(
    (
      await pageA.request.get(
        `/api/account/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`,
      )
    ).status(),
    200,
  );
  const accountPage = await goto(pageA, "/account");
  assert.equal(accountPage?.status(), 200);
  try {
    await pageA.getByText("Orders & invoices").waitFor();
  } catch (error) {
    const snapshot = await pageA.evaluate(() => ({
      url: location.href,
      title: document.title,
      body: document.body.innerText.slice(0, 800),
      redirect: document
        .querySelector('meta[name="next-page-redirect"]')
        ?.getAttribute("content"),
    }));
    const sessionResponse = await pageA.request.get("/api/auth/session");
    const session = await sessionResponse.json().catch(() => null);
    const [sessionState] =
      await sql`select u.role, exists(select 1 from sessions s where s.user_id=u.id and s.expires>now() and s.role=u.role) as active from users u where u.email=${customerA.email}`;
    throw new Error(
      `Customer account content missing: ${JSON.stringify({ snapshot, authenticated: Boolean(session?.user?.id), sessionState, errors })}; ${error instanceof Error ? error.message : "timeout"}`,
    );
  }
  await pageA
    .getByText(firstOrder.orderNumber, { exact: false })
    .first()
    .waitFor();
  await pageA.getByLabel("Display name").fill("QA Customer Alpha UI");
  await pageA.getByRole("button", { name: "Save profile" }).click();
  await pageA
    .getByRole("status")
    .filter({ hasText: "Profile saved." })
    .waitFor();
  const [profileAfterUI] =
    await sql`select name,role,profile_version from users where email=${customerA.email}`;
  assert.equal(profileAfterUI.name, "QA Customer Alpha UI");
  assert.equal(profileAfterUI.role, "Customer");
  assert.equal(profileAfterUI.profile_version, 3);
  assert.equal(
    await pageA.getByLabel("Email address (read only)").isEditable(),
    false,
  );
  await checkWidth(pageA);

  const accountOrderUrl = `/account/orders/${encodeURIComponent(firstOrder.orderNumber)}`;
  const detailResponse = await goto(pageA, accountOrderUrl);
  assert.equal(detailResponse?.status(), 200);
  await pageA.getByText("QA Snapshot Product").waitFor();
  await pageA.getByText("BDT 250.18", { exact: true }).first().waitFor();
  await checkWidth(pageA);
  const accountInvoiceUrl = `/account/invoices/${encodeURIComponent(firstInvoice.invoiceNumber)}`;
  const invoiceResponse = await goto(pageA, accountInvoiceUrl);
  assert.equal(invoiceResponse?.status(), 200);
  await pageA.getByRole("heading", { name: "Invoice", exact: true }).waitFor();
  await pageA.getByText("QA Snapshot Product").waitFor();
  await pageA.getByText("BDT 250.18", { exact: true }).first().waitFor();
  await pageA.getByRole("button", { name: "Print / Save as PDF" }).waitFor();
  await checkWidth(pageA);
  await pageA.setViewportSize({ width: 390, height: 844 });
  await checkWidth(pageA);
  await pageA.emulateMedia({ media: "print" });
  assert.equal(await pageA.locator(".invoice-doc").isVisible(), true);
  const pdfPath = "/tmp/kyven-invoice-qa.pdf";
  await pageA.pdf({ path: pdfPath, format: "A4", printBackground: true });
  const pdf = await readFile(pdfPath);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert(pdf.length > 1000);
  await unlink(pdfPath);
  await pageA.emulateMedia({ media: "screen" });

  assert.equal(errors.length, 0, errors.join("\n"));

  const paymentTables =
    await sql`select count(*)::int as n from pg_tables where schemaname='public' and tablename in ('payments','payment_records')`;
  assert.equal(paymentTables[0].n, 0);
  const audit =
    await sql`select count(*)::int as n from audit_logs where user_id=(select id from users where email=${customerA.email}) and event='Account profile updated'`;
  assert.equal(audit[0].n, 2);
  console.log(
    "Customer isolation, profile editing, admin permissions, concurrent updates, invoice lifecycle and responsive print/PDF QA passed.",
  );
} finally {
  for (const page of pages) await page.close().catch(() => {});
  await browser.close();
  await sql.end({ timeout: 3 });
  for (const file of [
    "/tmp/kyven-orders-fixture.json",
    "/tmp/kyven-invoice-qa.pdf",
  ])
    await unlink(file).catch(() => {});
}
