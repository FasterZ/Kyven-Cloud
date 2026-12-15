import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import postgres from "postgres";
import {
  customerInvoice,
  customerOrder,
  customerOrders,
  createDraftOrder,
  OrderIdempotencyConflict,
  OrderUnavailable,
} from "../lib/orders";
import { saveProduct } from "../lib/catalog";
import { formatMinor } from "../lib/money";
import { client, db } from "../lib/db";
import { users } from "../lib/schema";
import { eq } from "drizzle-orm";

const qaUrl = new URL(process.env.DATABASE_URL ?? "");
assert.equal(
  qaUrl.hostname,
  "127.0.0.1",
  "order tests must use local QA PostgreSQL",
);
assert.match(qaUrl.pathname, /^\/kyven_orders_qa_[a-z0-9_]+$/);
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
const customerAEmail = process.env.ORDER_TEST_CUSTOMER_A_EMAIL!;
const customerBEmail = process.env.ORDER_TEST_CUSTOMER_B_EMAIL!;
assert(customerAEmail && customerBEmail);

async function main() {
  try {
    const [customerA] = await db
      .select()
      .from(users)
      .where(eq(users.email, customerAEmail));
    const [customerB] = await db
      .select()
      .from(users)
      .where(eq(users.email, customerBEmail));
    assert(customerA && customerB);
    assert.equal(customerA.role, "Customer");
    assert.equal(customerB.role, "Customer");

    const slug = `qa-order-${randomUUID().slice(0, 8)}`;
    const initialProduct = {
      category: "minecraft",
      name: "QA Snapshot Product",
      slug,
      badge: "QA",
      description: "Disposable isolated order-domain fixture.",
      image: "",
      featured: false,
      position: 950000,
      status: "published" as const,
      plans: [
        {
          name: "QA Starter Plan",
          stock: 5,
          specs: { RAM: "4 GB", CPU: "2 vCPU" },
          features: [],
          rates: {
            "BDT-1": "125.09",
            "INR-6": "99.99",
            "USD-12": "7.05",
          },
        },
      ],
    };
    const createdProduct = await saveProduct(initialProduct, customerA.id);
    const [plan] =
      await sql`select id from plans where product_id=${createdProduct.id}`;
    assert(plan);

    const firstInput = {
      productId: createdProduct.id,
      planId: plan.id as string,
      billingMonths: 1 as const,
      currency: "BDT" as const,
      quantity: 2,
      idempotencyKey: randomUUID(),
    };
    const first = await createDraftOrder(
      customerA.id,
      customerA.id,
      firstInput,
    );
    assert.equal(first.duplicate, false);
    assert.equal(first.totalMinor, 25018);
    const [persistedOrder] =
      await sql`select * from orders where order_number=${first.orderNumber}`;
    const [persistedLine] =
      await sql`select * from order_items where order_id=${persistedOrder.id}`;
    const [persistedInvoice] =
      await sql`select * from invoices where order_id=${persistedOrder.id}`;
    const [persistedInvoiceLine] =
      await sql`select * from invoice_items where invoice_id=${persistedInvoice.id}`;
    assert.equal(persistedOrder.status, "draft");
    assert.equal(Number(persistedOrder.subtotal_minor), 25018);
    assert.equal(Number(persistedOrder.total_minor), 25018);
    assert.equal(Number(persistedLine.unit_amount_minor), 12509);
    assert.equal(Number(persistedLine.subtotal_minor), 25018);
    assert.equal(persistedLine.product_name, "QA Snapshot Product");
    assert.deepEqual(persistedLine.plan_specs, { RAM: "4 GB", CPU: "2 vCPU" });
    assert.equal(persistedInvoice.status, "draft");
    assert.equal(Number(persistedInvoice.total_minor), 25018);
    assert.equal(Number(persistedInvoiceLine.unit_amount_minor), 12509);
    assert.equal(persistedInvoiceLine.product_name, "QA Snapshot Product");
    assert.equal(persistedInvoiceLine.plan_specs.RAM, "4 GB");
    assert.equal(persistedInvoice.issue_date, null);
    assert.equal(persistedInvoice.due_date, null);

    const [updatedPlan] =
      await sql`select id from plans where product_id=${createdProduct.id}`;
    const updatedProduct = await saveProduct(
      {
        ...initialProduct,
        id: createdProduct.id,
        version: createdProduct.version,
        name: "QA Product Renamed After Purchase",
        plans: [
          {
            id: updatedPlan.id as string,
            name: "QA Plan Renamed",
            stock: 5,
            specs: { RAM: "32 GB", CPU: "8 vCPU" },
            features: [],
            rates: {
              "BDT-1": "999.99",
              "INR-6": "888.88",
              "USD-12": "77.77",
            },
          },
        ],
      },
      customerA.id,
    );
    assert.equal(updatedProduct.version, 2);
    const [currentCatalog] = await sql`
    select p.name as product_name,t.name as plan_name,t.specs,r.amount
    from products p join plans t on t.product_id=p.id join plan_prices r on r.plan_id=t.id
    where p.id=${createdProduct.id} and r.currency='BDT' and r.months=1`;
    assert.equal(
      currentCatalog.product_name,
      "QA Product Renamed After Purchase",
    );
    assert.equal(currentCatalog.plan_name, "QA Plan Renamed");
    assert.equal(Number(currentCatalog.amount), 99999);
    const inconsistentOrderId = randomUUID();
    await assert.rejects(
      sql.begin(async (tx) => {
        await tx`insert into orders (id,order_number,customer_id,idempotency_key,request_hash,status,currency,subtotal_minor,discount_minor,tax_minor,total_minor)
        values (${inconsistentOrderId},${"KY-ORD-BAD-" + randomUUID()},${customerA.id},${"qa-bad-" + randomUUID()},${"b".repeat(64)},'draft','BDT',0,0,0,0)`;
        await tx`insert into order_items (order_id,position,product_id,plan_id,product_name,plan_name,plan_specs,billing_months,currency,quantity,unit_amount_minor,subtotal_minor,discount_minor,tax_minor,total_minor)
        values (${inconsistentOrderId},0,${createdProduct.id},${plan.id},${currentCatalog.product_name},${currentCatalog.plan_name},${tx.json(currentCatalog.specs)},1,'BDT',1,${currentCatalog.amount},${currentCatalog.amount},0,0,${currentCatalog.amount})`;
      }),
      (error: { code?: string }) => error.code === "23514",
    );
    assert.equal(
      (
        await sql`select count(*)::int as n from orders where id=${inconsistentOrderId}`
      )[0].n,
      0,
    );
    const [unchangedLine] =
      await sql`select * from order_items where order_id=${persistedOrder.id}`;
    const [unchangedInvoiceLine] =
      await sql`select * from invoice_items where invoice_id=${persistedInvoice.id}`;
    assert.equal(unchangedLine.product_name, "QA Snapshot Product");
    assert.equal(unchangedLine.plan_name, "QA Starter Plan");
    assert.deepEqual(unchangedLine.plan_specs, { RAM: "4 GB", CPU: "2 vCPU" });
    assert.equal(Number(unchangedLine.unit_amount_minor), 12509);
    assert.equal(unchangedInvoiceLine.product_name, "QA Snapshot Product");
    assert.equal(unchangedInvoiceLine.plan_name, "QA Starter Plan");
    assert.deepEqual(unchangedInvoiceLine.plan_specs, {
      RAM: "4 GB",
      CPU: "2 vCPU",
    });
    assert.equal(Number(unchangedInvoiceLine.unit_amount_minor), 12509);
    assert.equal(
      Number(
        (
          await sql`select total_minor from invoices where id=${persistedInvoice.id}`
        )[0].total_minor,
      ),
      25018,
    );

    await assert.rejects(
      sql`update order_items set product_name='tampered' where id=${persistedLine.id}`,
      (error: { code?: string }) => error.code === "55000",
    );
    await assert.rejects(
      sql`update invoice_items set product_name='tampered' where id=${persistedInvoiceLine.id}`,
      (error: { code?: string }) => error.code === "55000",
    );
    await assert.rejects(
      sql`update invoices set total_minor=1 where id=${persistedInvoice.id}`,
      (error: { code?: string }) => error.code === "55000",
    );
    await assert.rejects(
      sql`update orders set customer_id=${customerB.id} where id=${persistedOrder.id}`,
      (error: { code?: string }) => error.code === "55000",
    );

    const inr = await createDraftOrder(customerA.id, customerA.id, {
      productId: createdProduct.id,
      planId: plan.id as string,
      billingMonths: 6,
      currency: "INR",
      quantity: 3,
      idempotencyKey: randomUUID(),
    });
    const usd = await createDraftOrder(customerA.id, customerA.id, {
      productId: createdProduct.id,
      planId: plan.id as string,
      billingMonths: 12,
      currency: "USD",
      quantity: 2,
      idempotencyKey: randomUUID(),
    });
    assert.equal(inr.totalMinor, 266664); // INR 888.88 x 3, after catalog edit.
    assert.equal(usd.totalMinor, 15554); // USD 77.77 x 2, after catalog edit.
    assert.equal(formatMinor(first.totalMinor, first.currency), "BDT 250.18");
    assert.equal(formatMinor(inr.totalMinor, inr.currency), "INR 2,666.64");
    assert.equal(formatMinor(usd.totalMinor, usd.currency), "USD 155.54");
    const [inrLine] =
      await sql`select oi.currency,oi.billing_months,oi.unit_amount_minor,oi.quantity,oi.subtotal_minor from order_items oi join orders o on o.id=oi.order_id where o.order_number=${inr.orderNumber}`;
    assert.equal(inrLine.currency, "INR");
    assert.equal(inrLine.billing_months, 6);
    assert.equal(Number(inrLine.unit_amount_minor), 88888);
    assert.equal(Number(inrLine.subtotal_minor), 266664);
    const [usdLine] =
      await sql`select oi.currency,oi.billing_months,oi.unit_amount_minor,oi.quantity,oi.subtotal_minor from order_items oi join orders o on o.id=oi.order_id where o.order_number=${usd.orderNumber}`;
    assert.equal(usdLine.currency, "USD");
    assert.equal(usdLine.billing_months, 12);
    assert.equal(Number(usdLine.unit_amount_minor), 7777);
    assert.equal(Number(usdLine.subtotal_minor), 15554);

    const parallelKey = "qa-parallel-" + randomUUID();
    const parallelInput = {
      productId: createdProduct.id,
      planId: plan.id as string,
      billingMonths: 1 as const,
      currency: "BDT" as const,
      quantity: 1,
      idempotencyKey: parallelKey,
    };
    const [duplicateA, duplicateB] = await Promise.all([
      createDraftOrder(customerA.id, customerA.id, parallelInput),
      createDraftOrder(customerA.id, customerA.id, parallelInput),
    ]);
    assert.equal(duplicateA.orderNumber, duplicateB.orderNumber);
    assert.equal(
      [duplicateA.duplicate, duplicateB.duplicate].filter(Boolean).length,
      1,
    );
    const duplicateKey = "qa-idem-" + randomUUID();
    const idempotentInput = {
      ...firstInput,
      idempotencyKey: duplicateKey,
      quantity: 1,
    };
    const [retryA, retryB] = await Promise.all([
      createDraftOrder(customerA.id, customerA.id, idempotentInput),
      createDraftOrder(customerA.id, customerA.id, idempotentInput),
    ]);
    assert.equal(retryA.orderNumber, retryB.orderNumber);
    assert.equal(
      [retryA.duplicate, retryB.duplicate].filter(Boolean).length,
      1,
    );
    const [idempotentCount] =
      await sql`select count(*)::int as n from orders where customer_id=${customerA.id} and idempotency_key=${duplicateKey}`;
    assert.equal(idempotentCount.n, 1);
    await assert.rejects(
      createDraftOrder(customerA.id, customerA.id, {
        ...idempotentInput,
        quantity: 2,
      }),
      OrderIdempotencyConflict,
    );
    await assert.rejects(
      createDraftOrder(customerA.id, customerB.id, {
        ...idempotentInput,
        idempotencyKey: randomUUID(),
      }),
      OrderUnavailable,
    );
    await assert.rejects(
      createDraftOrder(customerA.id, customerA.id, {
        ...idempotentInput,
        currency: "USD",
        billingMonths: 1,
        idempotencyKey: randomUUID(),
      }),
      OrderUnavailable,
    );
    await assert.rejects(
      createDraftOrder(customerA.id, customerA.id, {
        ...idempotentInput,
        quantity: 6,
        idempotencyKey: randomUUID(),
      }),
      OrderUnavailable,
    );

    const [sameOrderNumber] =
      await sql`select * from orders where order_number=${first.orderNumber}`;
    await assert.rejects(
      sql`insert into orders (id,order_number,customer_id,idempotency_key,request_hash,status,currency,subtotal_minor,discount_minor,tax_minor,total_minor)
      values (${randomUUID()},${sameOrderNumber.order_number},${customerA.id},${randomUUID()},${"f".repeat(64)},'draft',${sameOrderNumber.currency},0,0,0,0)`,
      (error: { code?: string }) => error.code === "23505",
    );
    const rawOrderId = randomUUID();
    const rawOrderNumber = "KY-ORD-QA-" + randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into orders (id,order_number,customer_id,idempotency_key,request_hash,status,currency,subtotal_minor,discount_minor,tax_minor,total_minor)
      values (${rawOrderId},${rawOrderNumber},${customerA.id},${"qa-raw-" + randomUUID()},${"a".repeat(64)},'draft','BDT',${currentCatalog.amount},0,0,${currentCatalog.amount})`;
      await tx`insert into order_items (order_id,position,product_id,plan_id,product_name,plan_name,plan_specs,billing_months,currency,quantity,unit_amount_minor,subtotal_minor,discount_minor,tax_minor,total_minor)
      values (${rawOrderId},0,${createdProduct.id},${plan.id},${currentCatalog.product_name},${currentCatalog.plan_name},${tx.json(currentCatalog.specs)},1,'BDT',1,${currentCatalog.amount},${currentCatalog.amount},0,0,${currentCatalog.amount})`;
    });
    await assert.rejects(
      sql.begin(async (tx) => {
        const [badInvoice] =
          await tx`insert into invoices (invoice_number,order_id,customer_id,currency,status,subtotal_minor,discount_minor,tax_minor,total_minor)
        values (${"KY-INV-BAD-" + randomUUID()},${rawOrderId},${customerA.id},'BDT','draft',0,0,0,0) returning id`;
        await tx`insert into invoice_items (invoice_id,order_id,order_item_id,position,product_name,plan_name,plan_specs,billing_months,currency,quantity,unit_amount_minor,subtotal_minor,discount_minor,tax_minor,total_minor)
        select ${badInvoice.id},oi.order_id,oi.id,0,oi.product_name,oi.plan_name,oi.plan_specs,oi.billing_months,oi.currency,oi.quantity,oi.unit_amount_minor,oi.subtotal_minor,oi.discount_minor,oi.tax_minor,oi.total_minor
        from order_items oi where oi.order_id=${rawOrderId}`;
      }),
      (error: { code?: string }) => error.code === "23514",
    );
    await assert.rejects(
      sql`insert into invoices (invoice_number,order_id,customer_id,currency,status,subtotal_minor,discount_minor,tax_minor,total_minor)
      values (${persistedInvoice.invoice_number},${rawOrderId},${customerA.id},'BDT','draft',0,0,0,0)`,
      (error: { code?: string }) => error.code === "23505",
    );

    assert.equal(await customerOrder(customerB.id, first.orderNumber), null);
    assert.equal(
      await customerInvoice(customerB.id, first.invoiceNumber),
      null,
    );
    assert(!(await customerOrders(customerB.id)).length);
    assert((await customerOrders(customerA.id)).length >= 5);
    const counts =
      await sql`select (select count(*)::int from orders where customer_id=${customerA.id} and id<>${rawOrderId}) as orders,(select count(*)::int from invoices where customer_id=${customerA.id}) as invoices`;
    assert.equal(counts[0].orders, counts[0].invoices);

    await writeFile(
      "/tmp/kyven-orders-fixture.json",
      JSON.stringify({
        customerAEmail,
        customerBEmail,
        orders: [
          {
            orderNumber: first.orderNumber,
            invoiceNumber: first.invoiceNumber,
          },
          { orderNumber: inr.orderNumber, invoiceNumber: inr.invoiceNumber },
          { orderNumber: usd.orderNumber, invoiceNumber: usd.invoiceNumber },
        ],
        productSlug: slug,
      }),
      { mode: 0o600 },
    );
    console.log(
      "Order domain QA passed: integer multi-currency totals, idempotency, ownership and immutable snapshots.",
    );
  } finally {
    await sql.end({ timeout: 3 });
    await client.end({ timeout: 3 });
  }
}
main().catch((error) => {
  console.error(
    "Order domain QA failed:",
    error instanceof Error ? error.message : "unknown error",
  );
  process.exitCode = 1;
});
