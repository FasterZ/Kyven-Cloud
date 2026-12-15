import { sql } from "drizzle-orm";
import { boolean, check } from "drizzle-orm/pg-core";
import {
  pgTable,
  text,
  integer,
  bigint,
  uuid,
  timestamp,
  date,
  jsonb,
  primaryKey,
  index,
  unique,
  foreignKey,
} from "drizzle-orm/pg-core";
const id = () => uuid("id").defaultRandom().primaryKey();
const created = () =>
  timestamp("created", { withTimezone: true }).defaultNow().notNull();
const ref = () =>
  uuid("user_id")
    .references(() => users.id)
    .notNull();
export const roles = pgTable("roles", { name: text().primaryKey() });
export const grants = pgTable(
  "permissions",
  {
    role: text()
      .references(() => roles.name)
      .notNull(),
    action: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.role, t.action] })],
);
export const users = pgTable("users", {
  id: id(),
  name: text().notNull(),
  email: text().unique().notNull(),
  digest: text().notNull(),
  role: text()
    .notNull()
    .default("Customer")
    .references(() => roles.name),
  verified: timestamp({ withTimezone: true }),
  factor: text(),
  lastStep: integer().default(0).notNull(),
  profileVersion: integer("profile_version").default(1).notNull(),
  created: created(),
});
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    user: ref(),
    expires: timestamp({ withTimezone: true }).notNull(),
    role: text().notNull(),
    created: created(),
  },
  (t) => [index().on(t.user)],
);
export const audit = pgTable(
  "audit_logs",
  { id: id(), user: ref(), event: text().notNull(), created: created() },
  (t) => [index().on(t.user, t.created)],
);
export const attempts = pgTable("attempts", {
  key: text().primaryKey(),
  hits: integer().notNull(),
  created: created(),
});
export const tokens = pgTable(
  "tokens",
  {
    hash: text().primaryKey(),
    user: ref(),
    purpose: text().notNull(),
    created: created(),
  },
  (t) => [index().on(t.user)],
);
export const interests = pgTable(
  "interests",
  { user: ref(), category: text().notNull(), created: created() },
  (t) => [primaryKey({ columns: [t.user, t.category] })],
);
import type { Site } from "./content";
export const settings = pgTable("site_settings", {
  key: text().primaryKey(),
  value: jsonb().$type<Site>().notNull(),
});
export const revisions = pgTable("site_revisions", {
  id: id(),
  user: ref(),
  created: created(),
  snapshot: jsonb().$type<Site>().notNull(),
});
export const assets = pgTable("media_assets", {
  id: id(),
  user: ref(),
  created: created(),
  webp: text().notNull(),
  label: text().notNull().default("Image"),
  archived: timestamp({ withTimezone: true }),
});
export const enrollment = pgTable("owner_invites", {
  hash: text().primaryKey(),
  expires: timestamp({ withTimezone: true }).notNull(),
});
export const categories = pgTable("categories", {
  slug: text().primaryKey(),
  name: text().notNull(),
  published: boolean().notNull().default(false),
  retired: boolean().notNull().default(false),
});
export const products = pgTable(
  "products",
  {
    id: id(),
    category: text()
      .notNull()
      .references(() => categories.slug),
    name: text().notNull(),
    slug: text().notNull().unique(),
    description: text().notNull(),
    badge: text().notNull(),
    image: text().notNull(),
    featured: boolean().notNull().default(false),
    position: integer().notNull(),
    status: text().notNull().default("draft"),
    version: integer().notNull().default(1),
    created: created(),
  },
  (t) => [
    index().on(t.category, t.status),
    check(
      "product_status",
      sql`${t.status} in ('draft','published','archived')`,
    ),
  ],
);
export const plans = pgTable(
  "plans",
  {
    id: id(),
    product: uuid("product_id")
      .notNull()
      .references(() => products.id),
    name: text().notNull(),
    specs: jsonb().$type<Record<string, string>>().notNull(),
    stock: integer(),
    position: integer().notNull(),
    retired: boolean().notNull().default(false),
  },
  (t) => [
    index().on(t.product),
    unique("plans_id_product_id_unique").on(t.id, t.product),
    check("stock_nonnegative", sql`${t.stock} is null or ${t.stock}>=0`),
  ],
);
export const prices = pgTable(
  "plan_prices",
  {
    plan: uuid("plan_id")
      .references(() => plans.id)
      .notNull(),
    currency: text().notNull(),
    months: integer().notNull(),
    amount: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.plan, t.currency, t.months] }),
    check("valid_cycle", sql`${t.months} in (1,3,6,12)`),
    check("valid_currency", sql`${t.currency} in ('BDT','USD','INR')`),
    check("positive_price", sql`${t.amount}>0`),
  ],
);
export const features = pgTable(
  "plan_features",
  {
    plan: uuid("plan_id")
      .references(() => plans.id)
      .notNull(),
    position: integer().notNull(),
    label: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.plan, t.position] })],
);

// Orders are internal records only. No customer checkout endpoint is exposed.
export const orders = pgTable(
  "orders",
  {
    id: id(),
    orderNumber: text("order_number").notNull().unique(),
    customer: uuid("customer_id")
      .references(() => users.id, { onDelete: "restrict" })
      .notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    status: text().notNull().default("draft"),
    version: integer().notNull().default(1),
    currency: text().notNull(),
    subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
    discountMinor: bigint("discount_minor", { mode: "number" })
      .notNull()
      .default(0),
    taxMinor: bigint("tax_minor", { mode: "number" }).notNull().default(0),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    created: created(),
    updated: timestamp("updated", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique("orders_customer_idempotency_key_unique").on(
      t.customer,
      t.idempotencyKey,
    ),
    unique("orders_id_customer_unique").on(t.id, t.customer),
    unique("orders_id_currency_unique").on(t.id, t.currency),
    index("orders_customer_created_idx").on(t.customer, t.created),
    index("orders_status_created_idx").on(t.status, t.created),
    check(
      "orders_status_valid",
      sql`${t.status} in ('draft','pending_review','cancelled')`,
    ),
    check("orders_currency_valid", sql`${t.currency} in ('BDT','INR','USD')`),
    check(
      "orders_amounts_nonnegative",
      sql`${t.subtotalMinor} >= 0 and ${t.discountMinor} >= 0 and ${t.taxMinor} >= 0 and ${t.totalMinor} >= 0 and ${t.discountMinor} <= ${t.subtotalMinor}`,
    ),
    check(
      "orders_total_integrity",
      sql`${t.totalMinor} = ${t.subtotalMinor} - ${t.discountMinor} + ${t.taxMinor}`,
    ),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    order: uuid("order_id").notNull(),
    position: integer().notNull(),
    product: uuid("product_id").notNull(),
    plan: uuid("plan_id").notNull(),
    productName: text("product_name").notNull(),
    planName: text("plan_name").notNull(),
    planSpecs: jsonb("plan_specs").$type<Record<string, string>>().notNull(),
    billingMonths: integer("billing_months").notNull(),
    currency: text().notNull(),
    quantity: integer().notNull(),
    unitAmountMinor: bigint("unit_amount_minor", { mode: "number" }).notNull(),
    subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
    discountMinor: bigint("discount_minor", { mode: "number" })
      .notNull()
      .default(0),
    taxMinor: bigint("tax_minor", { mode: "number" }).notNull().default(0),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    created: created(),
  },
  (t) => [
    unique("order_items_order_position_unique").on(t.order, t.position),
    unique("order_items_order_id_unique").on(t.order, t.id),
    index("order_items_order_idx").on(t.order),
    foreignKey({
      name: "order_items_order_currency_fk",
      columns: [t.order, t.currency],
      foreignColumns: [orders.id, orders.currency],
    }).onDelete("restrict"),
    foreignKey({
      name: "order_items_plan_product_fk",
      columns: [t.plan, t.product],
      foreignColumns: [plans.id, plans.product],
    }).onDelete("restrict"),
    foreignKey({
      name: "order_items_product_fk",
      columns: [t.product],
      foreignColumns: [products.id],
    }).onDelete("restrict"),
    check("order_items_cycle_valid", sql`${t.billingMonths} in (1,3,6,12)`),
    check(
      "order_items_currency_valid",
      sql`${t.currency} in ('BDT','INR','USD')`,
    ),
    check("order_items_quantity_valid", sql`${t.quantity} between 1 and 10000`),
    check(
      "order_items_amounts_nonnegative",
      sql`${t.unitAmountMinor} > 0 and ${t.subtotalMinor} >= 0 and ${t.discountMinor} >= 0 and ${t.taxMinor} >= 0 and ${t.totalMinor} >= 0 and ${t.discountMinor} <= ${t.subtotalMinor}`,
    ),
    check(
      "order_items_subtotal_integrity",
      sql`${t.subtotalMinor} = ${t.unitAmountMinor} * ${t.quantity}`,
    ),
    check(
      "order_items_total_integrity",
      sql`${t.totalMinor} = ${t.subtotalMinor} - ${t.discountMinor} + ${t.taxMinor}`,
    ),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    invoiceNumber: text("invoice_number").notNull().unique(),
    order: uuid("order_id").notNull(),
    customer: uuid("customer_id")
      .references(() => users.id, { onDelete: "restrict" })
      .notNull(),
    currency: text().notNull(),
    status: text().notNull().default("draft"),
    version: integer().notNull().default(1),
    subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
    discountMinor: bigint("discount_minor", { mode: "number" })
      .notNull()
      .default(0),
    taxMinor: bigint("tax_minor", { mode: "number" }).notNull().default(0),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    issueDate: timestamp("issue_date", { withTimezone: true }),
    dueDate: date("due_date", { mode: "string" }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    created: created(),
    updated: timestamp("updated", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique("invoices_order_unique").on(t.order),
    unique("invoices_id_order_unique").on(t.id, t.order),
    unique("invoices_id_customer_unique").on(t.id, t.customer),
    unique("invoices_id_currency_unique").on(t.id, t.currency),
    index("invoices_customer_created_idx").on(t.customer, t.created),
    index("invoices_status_created_idx").on(t.status, t.created),
    foreignKey({
      name: "invoices_order_customer_fk",
      columns: [t.order, t.customer],
      foreignColumns: [orders.id, orders.customer],
    }).onDelete("restrict"),
    foreignKey({
      name: "invoices_order_currency_fk",
      columns: [t.order, t.currency],
      foreignColumns: [orders.id, orders.currency],
    }).onDelete("restrict"),
    check(
      "invoices_status_valid",
      sql`${t.status} in ('draft','issued','overdue','void')`,
    ),
    check("invoices_currency_valid", sql`${t.currency} in ('BDT','INR','USD')`),
    check(
      "invoices_amounts_nonnegative",
      sql`${t.subtotalMinor} >= 0 and ${t.discountMinor} >= 0 and ${t.taxMinor} >= 0 and ${t.totalMinor} >= 0 and ${t.discountMinor} <= ${t.subtotalMinor}`,
    ),
    check(
      "invoices_total_integrity",
      sql`${t.totalMinor} = ${t.subtotalMinor} - ${t.discountMinor} + ${t.taxMinor}`,
    ),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: id(),
    invoice: uuid("invoice_id").notNull(),
    order: uuid("order_id").notNull(),
    orderItem: uuid("order_item_id").notNull(),
    position: integer().notNull(),
    productName: text("product_name").notNull(),
    planName: text("plan_name").notNull(),
    planSpecs: jsonb("plan_specs").$type<Record<string, string>>().notNull(),
    billingMonths: integer("billing_months").notNull(),
    currency: text().notNull(),
    quantity: integer().notNull(),
    unitAmountMinor: bigint("unit_amount_minor", { mode: "number" }).notNull(),
    subtotalMinor: bigint("subtotal_minor", { mode: "number" }).notNull(),
    discountMinor: bigint("discount_minor", { mode: "number" })
      .notNull()
      .default(0),
    taxMinor: bigint("tax_minor", { mode: "number" }).notNull().default(0),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    created: created(),
  },
  (t) => [
    unique("invoice_items_invoice_position_unique").on(t.invoice, t.position),
    unique("invoice_items_invoice_order_item_unique").on(
      t.invoice,
      t.orderItem,
    ),
    index("invoice_items_invoice_idx").on(t.invoice),
    foreignKey({
      name: "invoice_items_invoice_currency_fk",
      columns: [t.invoice, t.currency],
      foreignColumns: [invoices.id, invoices.currency],
    }).onDelete("restrict"),
    foreignKey({
      name: "invoice_items_invoice_order_fk",
      columns: [t.invoice, t.order],
      foreignColumns: [invoices.id, invoices.order],
    }).onDelete("restrict"),
    foreignKey({
      name: "invoice_items_order_item_fk",
      columns: [t.order, t.orderItem],
      foreignColumns: [orderItems.order, orderItems.id],
    }).onDelete("restrict"),
    check("invoice_items_cycle_valid", sql`${t.billingMonths} in (1,3,6,12)`),
    check(
      "invoice_items_currency_valid",
      sql`${t.currency} in ('BDT','INR','USD')`,
    ),
    check(
      "invoice_items_quantity_valid",
      sql`${t.quantity} between 1 and 10000`,
    ),
    check(
      "invoice_items_amounts_nonnegative",
      sql`${t.unitAmountMinor} > 0 and ${t.subtotalMinor} >= 0 and ${t.discountMinor} >= 0 and ${t.taxMinor} >= 0 and ${t.totalMinor} >= 0 and ${t.discountMinor} <= ${t.subtotalMinor}`,
    ),
    check(
      "invoice_items_subtotal_integrity",
      sql`${t.subtotalMinor} = ${t.unitAmountMinor} * ${t.quantity}`,
    ),
    check(
      "invoice_items_total_integrity",
      sql`${t.totalMinor} = ${t.subtotalMinor} - ${t.discountMinor} + ${t.taxMinor}`,
    ),
  ],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    order: uuid("order_id")
      .references(() => orders.id, { onDelete: "restrict" })
      .notNull(),
    actor: ref(),
    event: text().notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    created: created(),
  },
  (t) => [index("order_events_order_created_idx").on(t.order, t.created)],
);

export const invoiceEvents = pgTable(
  "invoice_events",
  {
    id: id(),
    invoice: uuid("invoice_id")
      .references(() => invoices.id, { onDelete: "restrict" })
      .notNull(),
    actor: ref(),
    event: text().notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    created: created(),
  },
  (t) => [index("invoice_events_invoice_created_idx").on(t.invoice, t.created)],
);
