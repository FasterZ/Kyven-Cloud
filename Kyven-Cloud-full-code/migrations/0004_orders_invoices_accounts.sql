CREATE TABLE "invoice_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"event" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"order_item_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"product_name" text NOT NULL,
	"plan_name" text NOT NULL,
	"plan_specs" jsonb NOT NULL,
	"billing_months" integer NOT NULL,
	"currency" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_amount_minor" bigint NOT NULL,
	"subtotal_minor" bigint NOT NULL,
	"discount_minor" bigint DEFAULT 0 NOT NULL,
	"tax_minor" bigint DEFAULT 0 NOT NULL,
	"total_minor" bigint NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_items_invoice_position_unique" UNIQUE("invoice_id","position"),
	CONSTRAINT "invoice_items_invoice_order_item_unique" UNIQUE("invoice_id","order_item_id"),
	CONSTRAINT "invoice_items_cycle_valid" CHECK ("invoice_items"."billing_months" in (1,3,6,12)),
	CONSTRAINT "invoice_items_currency_valid" CHECK ("invoice_items"."currency" in ('BDT','INR','USD')),
	CONSTRAINT "invoice_items_quantity_valid" CHECK ("invoice_items"."quantity" between 1 and 10000),
	CONSTRAINT "invoice_items_amounts_nonnegative" CHECK ("invoice_items"."unit_amount_minor" > 0 and "invoice_items"."subtotal_minor" >= 0 and "invoice_items"."discount_minor" >= 0 and "invoice_items"."tax_minor" >= 0 and "invoice_items"."total_minor" >= 0 and "invoice_items"."discount_minor" <= "invoice_items"."subtotal_minor"),
	CONSTRAINT "invoice_items_subtotal_integrity" CHECK ("invoice_items"."subtotal_minor" = "invoice_items"."unit_amount_minor" * "invoice_items"."quantity"),
	CONSTRAINT "invoice_items_total_integrity" CHECK ("invoice_items"."total_minor" = "invoice_items"."subtotal_minor" - "invoice_items"."discount_minor" + "invoice_items"."tax_minor")
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_number" text NOT NULL,
	"order_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"subtotal_minor" bigint NOT NULL,
	"discount_minor" bigint DEFAULT 0 NOT NULL,
	"tax_minor" bigint DEFAULT 0 NOT NULL,
	"total_minor" bigint NOT NULL,
	"issue_date" timestamp with time zone,
	"due_date" date,
	"voided_at" timestamp with time zone,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_invoice_number_unique" UNIQUE("invoice_number"),
	CONSTRAINT "invoices_order_unique" UNIQUE("order_id"),
	CONSTRAINT "invoices_id_order_unique" UNIQUE("id","order_id"),
	CONSTRAINT "invoices_id_customer_unique" UNIQUE("id","customer_id"),
	CONSTRAINT "invoices_id_currency_unique" UNIQUE("id","currency"),
	CONSTRAINT "invoices_status_valid" CHECK ("invoices"."status" in ('draft','issued','overdue','void')),
	CONSTRAINT "invoices_currency_valid" CHECK ("invoices"."currency" in ('BDT','INR','USD')),
	CONSTRAINT "invoices_amounts_nonnegative" CHECK ("invoices"."subtotal_minor" >= 0 and "invoices"."discount_minor" >= 0 and "invoices"."tax_minor" >= 0 and "invoices"."total_minor" >= 0 and "invoices"."discount_minor" <= "invoices"."subtotal_minor"),
	CONSTRAINT "invoices_total_integrity" CHECK ("invoices"."total_minor" = "invoices"."subtotal_minor" - "invoices"."discount_minor" + "invoices"."tax_minor")
);
--> statement-breakpoint
CREATE TABLE "order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"event" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"product_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"plan_name" text NOT NULL,
	"plan_specs" jsonb NOT NULL,
	"billing_months" integer NOT NULL,
	"currency" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_amount_minor" bigint NOT NULL,
	"subtotal_minor" bigint NOT NULL,
	"discount_minor" bigint DEFAULT 0 NOT NULL,
	"tax_minor" bigint DEFAULT 0 NOT NULL,
	"total_minor" bigint NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_items_order_position_unique" UNIQUE("order_id","position"),
	CONSTRAINT "order_items_order_id_unique" UNIQUE("order_id","id"),
	CONSTRAINT "order_items_cycle_valid" CHECK ("order_items"."billing_months" in (1,3,6,12)),
	CONSTRAINT "order_items_currency_valid" CHECK ("order_items"."currency" in ('BDT','INR','USD')),
	CONSTRAINT "order_items_quantity_valid" CHECK ("order_items"."quantity" between 1 and 10000),
	CONSTRAINT "order_items_amounts_nonnegative" CHECK ("order_items"."unit_amount_minor" > 0 and "order_items"."subtotal_minor" >= 0 and "order_items"."discount_minor" >= 0 and "order_items"."tax_minor" >= 0 and "order_items"."total_minor" >= 0 and "order_items"."discount_minor" <= "order_items"."subtotal_minor"),
	CONSTRAINT "order_items_subtotal_integrity" CHECK ("order_items"."subtotal_minor" = "order_items"."unit_amount_minor" * "order_items"."quantity"),
	CONSTRAINT "order_items_total_integrity" CHECK ("order_items"."total_minor" = "order_items"."subtotal_minor" - "order_items"."discount_minor" + "order_items"."tax_minor")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_number" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"currency" text NOT NULL,
	"subtotal_minor" bigint NOT NULL,
	"discount_minor" bigint DEFAULT 0 NOT NULL,
	"tax_minor" bigint DEFAULT 0 NOT NULL,
	"total_minor" bigint NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_order_number_unique" UNIQUE("order_number"),
	CONSTRAINT "orders_customer_idempotency_key_unique" UNIQUE("customer_id","idempotency_key"),
	CONSTRAINT "orders_id_customer_unique" UNIQUE("id","customer_id"),
	CONSTRAINT "orders_id_currency_unique" UNIQUE("id","currency"),
	CONSTRAINT "orders_status_valid" CHECK ("orders"."status" in ('draft','pending_review','cancelled')),
	CONSTRAINT "orders_currency_valid" CHECK ("orders"."currency" in ('BDT','INR','USD')),
	CONSTRAINT "orders_amounts_nonnegative" CHECK ("orders"."subtotal_minor" >= 0 and "orders"."discount_minor" >= 0 and "orders"."tax_minor" >= 0 and "orders"."total_minor" >= 0 and "orders"."discount_minor" <= "orders"."subtotal_minor"),
	CONSTRAINT "orders_total_integrity" CHECK ("orders"."total_minor" = "orders"."subtotal_minor" - "orders"."discount_minor" + "orders"."tax_minor")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "profile_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_id_product_id_unique" UNIQUE("id","product_id");--> statement-breakpoint
ALTER TABLE "invoice_events" ADD CONSTRAINT "invoice_events_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_events" ADD CONSTRAINT "invoice_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_currency_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoices"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_order_fk" FOREIGN KEY ("invoice_id","order_id") REFERENCES "public"."invoices"("id","order_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_order_item_fk" FOREIGN KEY ("order_id","order_item_id") REFERENCES "public"."order_items"("order_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_customer_fk" FOREIGN KEY ("order_id","customer_id") REFERENCES "public"."orders"("id","customer_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_currency_fk" FOREIGN KEY ("order_id","currency") REFERENCES "public"."orders"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_currency_fk" FOREIGN KEY ("order_id","currency") REFERENCES "public"."orders"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_plan_product_fk" FOREIGN KEY ("plan_id","product_id") REFERENCES "public"."plans"("id","product_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoice_events_invoice_created_idx" ON "invoice_events" USING btree ("invoice_id","created");--> statement-breakpoint
CREATE INDEX "invoice_items_invoice_idx" ON "invoice_items" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "invoices_customer_created_idx" ON "invoices" USING btree ("customer_id","created");--> statement-breakpoint
CREATE INDEX "invoices_status_created_idx" ON "invoices" USING btree ("status","created");--> statement-breakpoint
CREATE INDEX "order_events_order_created_idx" ON "order_events" USING btree ("order_id","created");--> statement-breakpoint
CREATE INDEX "order_items_order_idx" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orders_customer_created_idx" ON "orders" USING btree ("customer_id","created");--> statement-breakpoint
CREATE INDEX "orders_status_created_idx" ON "orders" USING btree ("status","created");
--> statement-breakpoint
INSERT INTO "permissions" ("role", "action")
SELECT roles.name, grants.action
FROM (VALUES
  ('Super Admin', 'orders.read'),
  ('Super Admin', 'orders.manage'),
  ('Super Admin', 'invoices.read'),
  ('Super Admin', 'invoices.manage'),
  ('Admin', 'orders.read'),
  ('Admin', 'orders.manage'),
  ('Admin', 'invoices.read'),
  ('Admin', 'invoices.manage')
) AS grants(role, action)
JOIN "roles" AS roles ON roles.name = grants.role
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE FUNCTION public.kyven_reject_snapshot_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'This snapshot or audit event is immutable' USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER order_items_immutable
BEFORE UPDATE OR DELETE ON "order_items"
FOR EACH ROW EXECUTE FUNCTION public.kyven_reject_snapshot_mutation();
--> statement-breakpoint
CREATE TRIGGER invoice_items_immutable
BEFORE UPDATE OR DELETE ON "invoice_items"
FOR EACH ROW EXECUTE FUNCTION public.kyven_reject_snapshot_mutation();
--> statement-breakpoint
CREATE TRIGGER order_events_append_only
BEFORE UPDATE OR DELETE ON "order_events"
FOR EACH ROW EXECUTE FUNCTION public.kyven_reject_snapshot_mutation();
--> statement-breakpoint
CREATE TRIGGER invoice_events_append_only
BEFORE UPDATE OR DELETE ON "invoice_events"
FOR EACH ROW EXECUTE FUNCTION public.kyven_reject_snapshot_mutation();
--> statement-breakpoint
CREATE FUNCTION public.kyven_guard_orders() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Orders are retained and cannot be deleted' USING ERRCODE = '55000';
  END IF;
  IF ROW(NEW.order_number, NEW.customer_id, NEW.idempotency_key, NEW.request_hash, NEW.currency,
         NEW.subtotal_minor, NEW.discount_minor, NEW.tax_minor, NEW.total_minor, NEW.created)
     IS DISTINCT FROM
     ROW(OLD.order_number, OLD.customer_id, OLD.idempotency_key, OLD.request_hash, OLD.currency,
         OLD.subtotal_minor, OLD.discount_minor, OLD.tax_minor, OLD.total_minor, OLD.created) THEN
    RAISE EXCEPTION 'Order ownership, number and totals are immutable' USING ERRCODE = '55000';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT ((OLD.status = 'draft' AND NEW.status IN ('pending_review', 'cancelled'))
         OR (OLD.status = 'pending_review' AND NEW.status = 'cancelled')) THEN
      RAISE EXCEPTION 'Invalid order status transition' USING ERRCODE = '55000';
    END IF;
    IF NEW.version <> OLD.version + 1 THEN
      RAISE EXCEPTION 'Order version must increase exactly once' USING ERRCODE = '55000';
    END IF;
  ELSE
    RAISE EXCEPTION 'Order updates must change an allowed status' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER orders_snapshot_guard
BEFORE UPDATE OR DELETE ON "orders"
FOR EACH ROW EXECUTE FUNCTION public.kyven_guard_orders();
--> statement-breakpoint
CREATE FUNCTION public.kyven_guard_invoices() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Invoices are retained and cannot be deleted' USING ERRCODE = '55000';
  END IF;
  IF ROW(NEW.invoice_number, NEW.order_id, NEW.customer_id, NEW.currency,
         NEW.subtotal_minor, NEW.discount_minor, NEW.tax_minor, NEW.total_minor, NEW.created)
     IS DISTINCT FROM
     ROW(OLD.invoice_number, OLD.order_id, OLD.customer_id, OLD.currency,
         OLD.subtotal_minor, OLD.discount_minor, OLD.tax_minor, OLD.total_minor, OLD.created) THEN
    RAISE EXCEPTION 'Invoice identity and totals are immutable' USING ERRCODE = '55000';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT ((OLD.status = 'draft' AND NEW.status IN ('issued', 'void'))
         OR (OLD.status = 'issued' AND NEW.status IN ('overdue', 'void'))
         OR (OLD.status = 'overdue' AND NEW.status = 'void')) THEN
      RAISE EXCEPTION 'Invalid invoice status transition' USING ERRCODE = '55000';
    END IF;
    IF NEW.version <> OLD.version + 1 THEN
      RAISE EXCEPTION 'Invoice version must increase exactly once' USING ERRCODE = '55000';
    END IF;
    IF NEW.status = 'issued' AND NEW.issue_date IS NULL THEN
      RAISE EXCEPTION 'Issued invoices require an issue date' USING ERRCODE = '55000';
    END IF;
    IF NEW.status = 'overdue' AND (NEW.issue_date IS NULL OR NEW.due_date IS NULL OR NEW.due_date >= CURRENT_DATE) THEN
      RAISE EXCEPTION 'Only an issued invoice past its due date can be overdue' USING ERRCODE = '55000';
    END IF;
    IF NEW.status = 'void' AND NEW.voided_at IS NULL THEN
      RAISE EXCEPTION 'Voided invoices require a void timestamp' USING ERRCODE = '55000';
    END IF;
    IF OLD.status <> 'draft' AND
       ROW(NEW.issue_date, NEW.due_date) IS DISTINCT FROM ROW(OLD.issue_date, OLD.due_date) THEN
      RAISE EXCEPTION 'Issued invoice dates are immutable' USING ERRCODE = '55000';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invoice updates must change an allowed status' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER invoices_snapshot_guard
BEFORE UPDATE OR DELETE ON "invoices"
FOR EACH ROW EXECUTE FUNCTION public.kyven_guard_invoices();
--> statement-breakpoint
CREATE FUNCTION public.kyven_check_order_totals() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_order uuid;
  header_subtotal bigint;
  header_discount bigint;
  header_tax bigint;
  header_total bigint;
  line_count bigint;
  line_subtotal numeric;
  line_discount numeric;
  line_tax numeric;
  line_total numeric;
BEGIN
  IF TG_TABLE_NAME = 'orders' THEN
    target_order := NEW.id;
  ELSE
    target_order := NEW.order_id;
  END IF;
  SELECT subtotal_minor, discount_minor, tax_minor, total_minor
    INTO header_subtotal, header_discount, header_tax, header_total
    FROM "orders" WHERE id = target_order;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT count(*), coalesce(sum(subtotal_minor), 0), coalesce(sum(discount_minor), 0),
         coalesce(sum(tax_minor), 0), coalesce(sum(total_minor), 0)
    INTO line_count, line_subtotal, line_discount, line_tax, line_total
    FROM "order_items" WHERE order_id = target_order;
  IF line_count = 0 OR header_subtotal <> line_subtotal OR header_discount <> line_discount
     OR header_tax <> line_tax OR header_total <> line_total THEN
    RAISE EXCEPTION 'Order totals must equal the exact sum of immutable order lines'
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER orders_totals_integrity
AFTER INSERT OR UPDATE ON "orders"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.kyven_check_order_totals();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER order_items_totals_integrity
AFTER INSERT ON "order_items"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.kyven_check_order_totals();
--> statement-breakpoint
CREATE FUNCTION public.kyven_check_invoice_totals() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_invoice uuid;
  header_subtotal bigint;
  header_discount bigint;
  header_tax bigint;
  header_total bigint;
  line_count bigint;
  line_subtotal numeric;
  line_discount numeric;
  line_tax numeric;
  line_total numeric;
BEGIN
  IF TG_TABLE_NAME = 'invoices' THEN
    target_invoice := NEW.id;
  ELSE
    target_invoice := NEW.invoice_id;
  END IF;
  SELECT subtotal_minor, discount_minor, tax_minor, total_minor
    INTO header_subtotal, header_discount, header_tax, header_total
    FROM "invoices" WHERE id = target_invoice;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT count(*), coalesce(sum(subtotal_minor), 0), coalesce(sum(discount_minor), 0),
         coalesce(sum(tax_minor), 0), coalesce(sum(total_minor), 0)
    INTO line_count, line_subtotal, line_discount, line_tax, line_total
    FROM "invoice_items" WHERE invoice_id = target_invoice;
  IF line_count = 0 OR header_subtotal <> line_subtotal OR header_discount <> line_discount
     OR header_tax <> line_tax OR header_total <> line_total THEN
    RAISE EXCEPTION 'Invoice totals must equal the exact sum of immutable invoice lines'
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER invoices_totals_integrity
AFTER INSERT OR UPDATE ON "invoices"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.kyven_check_invoice_totals();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER invoice_items_totals_integrity
AFTER INSERT ON "invoice_items"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.kyven_check_invoice_totals();