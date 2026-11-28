CREATE TABLE "home_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wish_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"message" text,
	"sent_by" text NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"via" text,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone,
	CONSTRAINT "home_offers_once" UNIQUE("wish_id","place_id")
);
--> statement-breakpoint
CREATE TABLE "home_wishes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resident_id" uuid,
	"guest_name" text,
	"guest_phone" text,
	"owner_token_hash" text,
	"text" text NOT NULL,
	"public_text" text NOT NULL,
	"operation" text,
	"bedrooms" integer,
	"budget_max" integer,
	"move_when" text,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"embedding" jsonb,
	"status" text DEFAULT 'active' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "home_wishes_owner_token_hash_unique" UNIQUE("owner_token_hash")
);
--> statement-breakpoint
ALTER TABLE "home_offers" ADD CONSTRAINT "home_offers_wish_id_home_wishes_id_fk" FOREIGN KEY ("wish_id") REFERENCES "public"."home_wishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_offers" ADD CONSTRAINT "home_offers_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_wishes" ADD CONSTRAINT "home_wishes_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "public"."residents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "home_offers_place_idx" ON "home_offers" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "home_wishes_resident_idx" ON "home_wishes" USING btree ("resident_id");--> statement-breakpoint
CREATE INDEX "home_wishes_status_idx" ON "home_wishes" USING btree ("status");