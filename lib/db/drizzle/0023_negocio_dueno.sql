ALTER TABLE "places" ADD COLUMN "owner_resident_id" uuid;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_owner_resident_id_residents_id_fk" FOREIGN KEY ("owner_resident_id") REFERENCES "public"."residents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "places" AS p SET "owner_resident_id" = r."id" FROM "residents" AS r WHERE r."phone" = p."whatsapp" AND r."role" <> 'admin' AND p."owner_resident_id" IS NULL;
