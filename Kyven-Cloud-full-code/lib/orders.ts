import { createHash, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "./db";
import {
  audit,
  categories,
  invoiceEvents,
  invoiceItems,
  invoices,
  orderEvents,
  orderItems,
  orders,
  plans,
  prices,
  products,
  settings,
  users,
} from "./schema";
import { codes } from "./product";
import { z } from "zod";

const currencySchema = z.enum(codes);
const cycleSchema = z.union([
  z.literal(1),
  z.literal(3),
  z.literal(6),
  z.literal(12),
]);
const orderStatusSchema = z.enum(["draft", "pending_review", "cancelled"]);
const invoiceStatusSchema = z.enum(["draft", "issued", "overdue", "void"]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;
export const orderStatuses = orderStatusSchema.options;
export const invoiceStatuses = invoiceStatusSchema.options;

const createDraftSchema = z
  .object({
    productId: z.uuid(),
    planId: z.uuid(),
    billingMonths: cycleSchema,
    currency: currencySchema,
    quantity: z.number().int().min(1).max(10_000),
    idempotencyKey: z
      .string()
      .min(16)
      .max(128)
      .regex(/^[A-Za-z0-9._:-]+$/),
  })
  .strict();
export type CreateDraftOrderInput = z.infer<typeof createDraftSchema>;

export class OrderInputError extends Error {}
export class OrderUnavailable extends Error {}
export class OrderIdempotencyConflict extends Error {}
function orderNumber() {
  return `KY-ORD-${randomUUID().replaceAll("-", "").toUpperCase()}`;
}
function invoiceNumber() {
  return `KY-INV-${randomUUID().replaceAll("-", "").toUpperCase()}`;
}
function minorAmount(unitMinor: number, quantity: number) {
  if (!Number.isSafeInteger(unitMinor) || unitMinor <= 0)
    throw new OrderUnavailable("No valid catalog price is available.");
  const total = BigInt(unitMinor) * BigInt(quantity);
  if (total > BigInt(Number.MAX_SAFE_INTEGER))
    throw new OrderUnavailable(
      "The requested total is outside the supported range.",
    );
  return Number(total);
}
function canonicalHash(input: CreateDraftOrderInput) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        productId: input.productId,
        planId: input.planId,
        billingMonths: input.billingMonths,
        currency: input.currency,
        quantity: input.quantity,
      }),
    )
    .digest("hex");
}

/**
 * Internal domain operation for QA and the future approved checkout milestone.
 * It is deliberately not exposed by an HTTP checkout route. It only creates a
 * customer's own draft order and a draft invoice; it never reserves stock,
 * accepts money, marks a payment, or provisions a service.
 */
export async function createDraftOrder(
  customerId: string,
  actorId: string,
  rawInput: CreateDraftOrderInput,
) {
  const parsed = createDraftSchema.safeParse(rawInput);
  if (!parsed.success) throw new OrderInputError("Invalid order request.");
  const input = parsed.data;
  if (customerId !== actorId)
    throw new OrderUnavailable("Customers can only create their own draft.");
  const requestHash = canonicalHash(input);

  return db.transaction(async (tx) => {
    const [customer] = await tx
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(eq(users.id, customerId))
      .for("share");
    if (!customer || customer.role !== "Customer")
      throw new OrderUnavailable("Customer account is not available.");

    // Serialize duplicate keys for the same customer without holding an
    // application lock between calls. The unique constraint remains the final guard.
    const lockKey = `${customerId}:${input.idempotencyKey}`;
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
    );
    const [existing] = await tx
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        requestHash: orders.requestHash,
        status: orders.status,
        currency: orders.currency,
        totalMinor: orders.totalMinor,
      })
      .from(orders)
      .where(
        and(
          eq(orders.customer, customerId),
          eq(orders.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (existing) {
      if (existing.requestHash !== requestHash)
        throw new OrderIdempotencyConflict(
          "This request key was already used for a different order.",
        );
      const [invoice] = await tx
        .select({ invoiceNumber: invoices.invoiceNumber })
        .from(invoices)
        .where(eq(invoices.order, existing.id));
      if (!invoice) throw new Error("Draft invoice invariant failed.");
      return {
        orderNumber: existing.orderNumber,
        invoiceNumber: invoice.invoiceNumber,
        status: existing.status as OrderStatus,
        currency: existing.currency,
        totalMinor: existing.totalMinor,
        duplicate: true,
      };
    }

    // Catalog edits/publication lock the storefront row before writing. This
    // shared lock makes the selected product, plan, specs and price one snapshot.
    const [catalogLock] = await tx
      .select({ key: settings.key })
      .from(settings)
      .where(eq(settings.key, "storefront"))
      .for("share");
    if (!catalogLock) throw new OrderUnavailable("Catalog is not available.");

    const [product] = await tx
      .select({
        id: products.id,
        category: products.category,
        name: products.name,
        status: products.status,
      })
      .from(products)
      .where(eq(products.id, input.productId))
      .for("share");
    if (!product || product.status !== "published")
      throw new OrderUnavailable("The selected product is not orderable.");
    const [category] = await tx
      .select({ published: categories.published, retired: categories.retired })
      .from(categories)
      .where(eq(categories.slug, product.category))
      .for("share");
    if (!category?.published || category.retired)
      throw new OrderUnavailable("The selected product is not orderable.");
    const [plan] = await tx
      .select({
        id: plans.id,
        product: plans.product,
        name: plans.name,
        specs: plans.specs,
        stock: plans.stock,
        retired: plans.retired,
      })
      .from(plans)
      .where(eq(plans.id, input.planId))
      .for("share");
    if (!plan || plan.product !== product.id || plan.retired)
      throw new OrderUnavailable("The selected plan is not available.");
    if (plan.stock !== null && plan.stock < input.quantity)
      throw new OrderUnavailable("The selected plan has insufficient stock.");
    const [price] = await tx
      .select({ amount: prices.amount })
      .from(prices)
      .where(
        and(
          eq(prices.plan, plan.id),
          eq(prices.currency, input.currency),
          eq(prices.months, input.billingMonths),
        ),
      )
      .for("share");
    if (!price)
      throw new OrderUnavailable("No price is configured for that selection.");

    const subtotalMinor = minorAmount(price.amount, input.quantity);
    const discountMinor = 0;
    const taxMinor = 0;
    const totalMinor = subtotalMinor - discountMinor + taxMinor;
    const [order] = await tx
      .insert(orders)
      .values({
        orderNumber: orderNumber(),
        customer: customerId,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        status: "draft",
        currency: input.currency,
        subtotalMinor,
        discountMinor,
        taxMinor,
        totalMinor,
      })
      .returning();
    const [item] = await tx
      .insert(orderItems)
      .values({
        order: order.id,
        position: 0,
        product: product.id,
        plan: plan.id,
        productName: product.name,
        planName: plan.name,
        planSpecs: plan.specs,
        billingMonths: input.billingMonths,
        currency: input.currency,
        quantity: input.quantity,
        unitAmountMinor: price.amount,
        subtotalMinor,
        discountMinor,
        taxMinor,
        totalMinor,
      })
      .returning();
    const [invoice] = await tx
      .insert(invoices)
      .values({
        invoiceNumber: invoiceNumber(),
        order: order.id,
        customer: customerId,
        currency: input.currency,
        status: "draft",
        subtotalMinor,
        discountMinor,
        taxMinor,
        totalMinor,
      })
      .returning();
    await tx.insert(invoiceItems).values({
      invoice: invoice.id,
      order: order.id,
      orderItem: item.id,
      position: 0,
      productName: item.productName,
      planName: item.planName,
      planSpecs: item.planSpecs,
      billingMonths: item.billingMonths,
      currency: item.currency,
      quantity: item.quantity,
      unitAmountMinor: item.unitAmountMinor,
      subtotalMinor: item.subtotalMinor,
      discountMinor: item.discountMinor,
      taxMinor: item.taxMinor,
      totalMinor: item.totalMinor,
    });
    await tx.insert(orderEvents).values({
      order: order.id,
      actor: actorId,
      event: "Draft order created",
      toStatus: "draft",
    });
    await tx.insert(invoiceEvents).values({
      invoice: invoice.id,
      actor: actorId,
      event: "Draft invoice created",
      toStatus: "draft",
    });
    await tx.insert(audit).values({
      user: actorId,
      event: `Draft order created · ${order.orderNumber}`,
    });
    return {
      orderNumber: order.orderNumber,
      invoiceNumber: invoice.invoiceNumber,
      status: "draft" as const,
      currency: input.currency,
      totalMinor,
      duplicate: false,
    };
  });
}

const orderTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ["pending_review", "cancelled"],
  pending_review: ["cancelled"],
  cancelled: [],
};
export async function changeOrderStatus(args: {
  orderNumber: string;
  status: OrderStatus;
  expectedVersion: number;
  actorId: string;
}) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, args.orderNumber))
      .for("update");
    if (!current) return { kind: "not_found" as const };
    if (current.version !== args.expectedVersion)
      return { kind: "stale" as const };
    if (!orderTransitions[current.status as OrderStatus]?.includes(args.status))
      return { kind: "transition" as const };
    const [updated] = await tx
      .update(orders)
      .set({
        status: args.status,
        version: current.version + 1,
        updated: new Date(),
      })
      .where(
        and(
          eq(orders.id, current.id),
          eq(orders.version, args.expectedVersion),
        ),
      )
      .returning({ version: orders.version, status: orders.status });
    if (!updated) return { kind: "stale" as const };
    await tx.insert(orderEvents).values({
      order: current.id,
      actor: args.actorId,
      event: `Order status changed · ${current.status} → ${updated.status}`,
      fromStatus: current.status,
      toStatus: updated.status,
    });
    await tx.insert(audit).values({
      user: args.actorId,
      event: `Order status changed · ${current.orderNumber} · ${current.status} → ${updated.status}`,
    });
    return { kind: "updated" as const, ...updated };
  });
}

const invoiceTransitions: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  draft: ["issued", "void"],
  issued: ["overdue", "void"],
  overdue: ["void"],
  void: [],
};
export async function changeInvoiceStatus(args: {
  invoiceNumber: string;
  status: InvoiceStatus;
  expectedVersion: number;
  dueDate?: string;
  actorId: string;
}) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.invoiceNumber, args.invoiceNumber))
      .for("update");
    if (!current) return { kind: "not_found" as const };
    if (current.version !== args.expectedVersion)
      return { kind: "stale" as const };
    if (
      !invoiceTransitions[current.status as InvoiceStatus]?.includes(
        args.status,
      )
    )
      return { kind: "transition" as const };
    if (args.status === "overdue") {
      if (
        !current.dueDate ||
        current.dueDate >= new Date().toISOString().slice(0, 10)
      )
        return { kind: "transition" as const };
    }
    const issueDate = args.status === "issued" ? new Date() : current.issueDate;
    const dueDate =
      args.status === "issued"
        ? (args.dueDate ?? current.dueDate)
        : current.dueDate;
    const voidedAt = args.status === "void" ? new Date() : current.voidedAt;
    const [updated] = await tx
      .update(invoices)
      .set({
        status: args.status,
        version: current.version + 1,
        issueDate,
        dueDate,
        voidedAt,
        updated: new Date(),
      })
      .where(
        and(
          eq(invoices.id, current.id),
          eq(invoices.version, args.expectedVersion),
        ),
      )
      .returning({ version: invoices.version, status: invoices.status });
    if (!updated) return { kind: "stale" as const };
    await tx.insert(invoiceEvents).values({
      invoice: current.id,
      actor: args.actorId,
      event: `Invoice status changed · ${current.status} → ${updated.status}`,
      fromStatus: current.status,
      toStatus: updated.status,
    });
    await tx.insert(audit).values({
      user: args.actorId,
      event: `Invoice status changed · ${current.invoiceNumber} · ${current.status} → ${updated.status}`,
    });
    return { kind: "updated" as const, ...updated };
  });
}

function searchTerm(q: string) {
  return `%${q.trim().slice(0, 100)}%`;
}
export async function adminOrders(args: {
  q: string;
  status: string;
  page: number;
  includeCustomer: boolean;
}) {
  const term = searchTerm(args.q);
  const status = orderStatusSchema.safeParse(args.status);
  const filters = [
    status.success ? eq(orders.status, status.data) : undefined,
    args.q.trim()
      ? args.includeCustomer
        ? or(
            ilike(orders.orderNumber, term),
            ilike(users.name, term),
            ilike(users.email, term),
            sql`exists (select 1 from order_items oi where oi.order_id = ${orders.id} and oi.product_name ilike ${term})`,
          )
        : or(
            ilike(orders.orderNumber, term),
            sql`exists (select 1 from order_items oi where oi.order_id = ${orders.id} and oi.product_name ilike ${term})`,
          )
      : undefined,
  ];
  const where = and(...filters);
  const rows = await db
    .select({
      orderNumber: orders.orderNumber,
      status: orders.status,
      version: orders.version,
      currency: orders.currency,
      totalMinor: orders.totalMinor,
      created: orders.created,
      productSummary: sql<string>`(select string_agg(oi.product_name, ', ' order by oi.position) from order_items oi where oi.order_id = ${orders.id})`,
      customerName: args.includeCustomer
        ? users.name
        : sql<string | null>`null`,
      customerEmail: args.includeCustomer
        ? users.email
        : sql<string | null>`null`,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.customer))
    .where(where)
    .orderBy(desc(orders.created), desc(orders.id))
    .limit(20)
    .offset(args.page * 20);
  const [total] = await db
    .select({ total: count() })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.customer))
    .where(where);
  return { rows, total: total.total, page: args.page, pageSize: 20 };
}

export async function adminInvoices(args: {
  q: string;
  status: string;
  page: number;
  includeCustomer: boolean;
}) {
  const term = searchTerm(args.q);
  const status = invoiceStatusSchema.safeParse(args.status);
  const filters = [
    status.success ? eq(invoices.status, status.data) : undefined,
    args.q.trim()
      ? or(
          ilike(invoices.invoiceNumber, term),
          ilike(orders.orderNumber, term),
          ...(args.includeCustomer
            ? [ilike(users.name, term), ilike(users.email, term)]
            : []),
        )
      : undefined,
  ];
  const where = and(...filters);
  const rows = await db
    .select({
      invoiceNumber: invoices.invoiceNumber,
      orderNumber: orders.orderNumber,
      status: invoices.status,
      version: invoices.version,
      currency: invoices.currency,
      totalMinor: invoices.totalMinor,
      created: invoices.created,
      customerName: args.includeCustomer
        ? users.name
        : sql<string | null>`null`,
      customerEmail: args.includeCustomer
        ? users.email
        : sql<string | null>`null`,
    })
    .from(invoices)
    .innerJoin(orders, eq(orders.id, invoices.order))
    .innerJoin(users, eq(users.id, invoices.customer))
    .where(where)
    .orderBy(desc(invoices.created), desc(invoices.id))
    .limit(20)
    .offset(args.page * 20);
  const [total] = await db
    .select({ total: count() })
    .from(invoices)
    .innerJoin(orders, eq(orders.id, invoices.order))
    .innerJoin(users, eq(users.id, invoices.customer))
    .where(where);
  return { rows, total: total.total, page: args.page, pageSize: 20 };
}

export async function customerOrders(customerId: string) {
  return db
    .select({
      orderNumber: orders.orderNumber,
      status: orders.status,
      currency: orders.currency,
      totalMinor: orders.totalMinor,
      created: orders.created,
      invoiceNumber: invoices.invoiceNumber,
      invoiceStatus: invoices.status,
    })
    .from(orders)
    .leftJoin(invoices, eq(invoices.order, orders.id))
    .where(eq(orders.customer, customerId))
    .orderBy(desc(orders.created), desc(orders.id))
    .limit(100);
}

export async function customerOrder(
  customerId: string,
  orderNumberValue: string,
) {
  const [order] = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      version: orders.version,
      currency: orders.currency,
      subtotalMinor: orders.subtotalMinor,
      discountMinor: orders.discountMinor,
      taxMinor: orders.taxMinor,
      totalMinor: orders.totalMinor,
      created: orders.created,
    })
    .from(orders)
    .where(
      and(
        eq(orders.orderNumber, orderNumberValue),
        eq(orders.customer, customerId),
      ),
    )
    .limit(1);
  if (!order) return null;
  const [items, invoice] = await Promise.all([
    db
      .select()
      .from(orderItems)
      .where(eq(orderItems.order, order.id))
      .orderBy(asc(orderItems.position)),
    db
      .select({
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
      })
      .from(invoices)
      .where(eq(invoices.order, order.id))
      .limit(1),
  ]);
  return { ...order, items, invoice: invoice[0] ?? null };
}

export async function customerInvoice(
  customerId: string,
  invoiceNumberValue: string,
) {
  const [invoice] = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      orderId: invoices.order,
      orderNumber: orders.orderNumber,
      status: invoices.status,
      currency: invoices.currency,
      subtotalMinor: invoices.subtotalMinor,
      discountMinor: invoices.discountMinor,
      taxMinor: invoices.taxMinor,
      totalMinor: invoices.totalMinor,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      created: invoices.created,
      customerName: users.name,
      customerEmail: users.email,
    })
    .from(invoices)
    .innerJoin(orders, eq(orders.id, invoices.order))
    .innerJoin(users, eq(users.id, invoices.customer))
    .where(
      and(
        eq(invoices.invoiceNumber, invoiceNumberValue),
        eq(invoices.customer, customerId),
      ),
    )
    .limit(1);
  if (!invoice) return null;
  const items = await db
    .select()
    .from(invoiceItems)
    .where(eq(invoiceItems.invoice, invoice.id))
    .orderBy(asc(invoiceItems.position));
  return { ...invoice, items };
}

export async function adminOrder(
  orderNumberValue: string,
  includeCustomer: boolean,
) {
  const [order] = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerId: includeCustomer ? users.id : sql<string | null>`null`,
      customerName: includeCustomer ? users.name : sql<string | null>`null`,
      customerEmail: includeCustomer ? users.email : sql<string | null>`null`,
      status: orders.status,
      version: orders.version,
      currency: orders.currency,
      subtotalMinor: orders.subtotalMinor,
      discountMinor: orders.discountMinor,
      taxMinor: orders.taxMinor,
      totalMinor: orders.totalMinor,
      created: orders.created,
      updated: orders.updated,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.customer))
    .where(eq(orders.orderNumber, orderNumberValue))
    .limit(1);
  if (!order) return null;
  const [items, invoice, events] = await Promise.all([
    db
      .select()
      .from(orderItems)
      .where(eq(orderItems.order, order.id))
      .orderBy(asc(orderItems.position)),
    db
      .select({
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
      })
      .from(invoices)
      .where(eq(invoices.order, order.id))
      .limit(1),
    db
      .select({
        event: orderEvents.event,
        fromStatus: orderEvents.fromStatus,
        toStatus: orderEvents.toStatus,
        created: orderEvents.created,
        actorName: users.name,
        actorRole: users.role,
      })
      .from(orderEvents)
      .innerJoin(users, eq(users.id, orderEvents.actor))
      .where(eq(orderEvents.order, order.id))
      .orderBy(desc(orderEvents.created), desc(orderEvents.id)),
  ]);
  return { ...order, items, invoice: invoice[0] ?? null, events };
}

export async function adminInvoice(
  invoiceNumberValue: string,
  includeCustomer: boolean,
) {
  const [invoice] = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      orderId: invoices.order,
      orderNumber: orders.orderNumber,
      customerId: includeCustomer ? users.id : sql<string | null>`null`,
      customerName: includeCustomer ? users.name : sql<string | null>`null`,
      customerEmail: includeCustomer ? users.email : sql<string | null>`null`,
      status: invoices.status,
      version: invoices.version,
      currency: invoices.currency,
      subtotalMinor: invoices.subtotalMinor,
      discountMinor: invoices.discountMinor,
      taxMinor: invoices.taxMinor,
      totalMinor: invoices.totalMinor,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      voidedAt: invoices.voidedAt,
      created: invoices.created,
      updated: invoices.updated,
    })
    .from(invoices)
    .innerJoin(orders, eq(orders.id, invoices.order))
    .innerJoin(users, eq(users.id, invoices.customer))
    .where(eq(invoices.invoiceNumber, invoiceNumberValue))
    .limit(1);
  if (!invoice) return null;
  const [items, events] = await Promise.all([
    db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoice, invoice.id))
      .orderBy(asc(invoiceItems.position)),
    db
      .select({
        event: invoiceEvents.event,
        fromStatus: invoiceEvents.fromStatus,
        toStatus: invoiceEvents.toStatus,
        created: invoiceEvents.created,
        actorName: users.name,
        actorRole: users.role,
      })
      .from(invoiceEvents)
      .innerJoin(users, eq(users.id, invoiceEvents.actor))
      .where(eq(invoiceEvents.invoice, invoice.id))
      .orderBy(desc(invoiceEvents.created), desc(invoiceEvents.id)),
  ]);
  return { ...invoice, items, events };
}
