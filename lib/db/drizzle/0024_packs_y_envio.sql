ALTER TABLE "places" ADD COLUMN "order_rules" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD COLUMN "pack_size" integer;