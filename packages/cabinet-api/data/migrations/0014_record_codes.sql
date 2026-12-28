-- Existing rows get numbers in the order they were created.
ALTER TABLE "patients" ADD COLUMN "number" integer;--> statement-breakpoint
UPDATE "patients" SET "number" = numbered."n" FROM (SELECT "id", row_number() OVER (PARTITION BY "tenant_id" ORDER BY "created_at", "id") AS "n" FROM "patients") AS numbered WHERE numbered."id" = "patients"."id";--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "next_patient_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
UPDATE "tenants" SET "next_patient_number" = COALESCE((SELECT max("number") FROM "patients" WHERE "patients"."tenant_id" = "tenants"."id"), 0) + 1;--> statement-breakpoint
ALTER TABLE "consent_documents" ADD COLUMN "sequence" integer;--> statement-breakpoint
UPDATE "consent_documents" SET "sequence" = numbered."n" FROM (SELECT "id", row_number() OVER (PARTITION BY "patient_id" ORDER BY "created_at", "id") AS "n" FROM "consent_documents") AS numbered WHERE numbered."id" = "consent_documents"."id";--> statement-breakpoint
ALTER TABLE "consent_documents" ALTER COLUMN "sequence" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "consent_documents_sequence_idx" ON "consent_documents" USING btree ("patient_id","sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "patients_number_idx" ON "patients" USING btree ("tenant_id","number");
