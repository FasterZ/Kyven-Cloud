CREATE TABLE "categories" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"retired" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_features" (
	"plan_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "plan_features_plan_id_position_pk" PRIMARY KEY("plan_id","position")
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"name" text NOT NULL,
	"specs" jsonb NOT NULL,
	"stock" integer,
	"position" integer NOT NULL,
	"retired" boolean DEFAULT false NOT NULL,
	CONSTRAINT "stock_nonnegative" CHECK ("plans"."stock" is null or "plans"."stock">=0)
);
--> statement-breakpoint
CREATE TABLE "plan_prices" (
	"plan_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"months" integer NOT NULL,
	"amount" integer NOT NULL,
	CONSTRAINT "plan_prices_plan_id_currency_months_pk" PRIMARY KEY("plan_id","currency","months"),
	CONSTRAINT "valid_cycle" CHECK ("plan_prices"."months" in (1,3,6,12)),
	CONSTRAINT "valid_currency" CHECK ("plan_prices"."currency" in ('BDT','USD','INR')),
	CONSTRAINT "positive_price" CHECK ("plan_prices"."amount">0)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text NOT NULL,
	"badge" text NOT NULL,
	"image" text NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug"),
	CONSTRAINT "product_status" CHECK ("products"."status" in ('draft','published','archived'))
);
--> statement-breakpoint
ALTER TABLE "plan_features" ADD CONSTRAINT "plan_features_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_prices" ADD CONSTRAINT "plan_prices_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "public"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plans_product_id_index" ON "plans" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "products_category_status_index" ON "products" USING btree ("category","status");--> statement-breakpoint
INSERT INTO categories(slug,name,published)
SELECT category->>'slug',category->>'name',(category->>'published')::boolean
FROM site_settings CROSS JOIN LATERAL jsonb_array_elements(value->'categories') AS category
WHERE key='storefront' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO permissions(role,action) SELECT name,'catalog.edit' FROM roles WHERE name IN ('Super Admin','Admin') ON CONFLICT DO NOTHING;
