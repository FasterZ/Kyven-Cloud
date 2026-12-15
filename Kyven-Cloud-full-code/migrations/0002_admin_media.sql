ALTER TABLE "media_assets" ADD COLUMN "label" text DEFAULT 'Image' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "archived" timestamp with time zone;--> statement-breakpoint
INSERT INTO permissions(role,action) SELECT name,'audit.read' FROM roles WHERE name IN ('Super Admin','Admin') ON CONFLICT DO NOTHING;
