CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" text,
	"price_bani" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "service_id" uuid;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "services_tenant_idx" ON "services" USING btree ("tenant_id","name");--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_files" DROP CONSTRAINT "media_files_patient_id_patients_id_fk";
--> statement-breakpoint
ALTER TABLE "consent_templates" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "consents" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "patients" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "consent_templates" CASCADE;--> statement-breakpoint
DROP TABLE "consents" CASCADE;--> statement-breakpoint
DROP TABLE "patients" CASCADE;--> statement-breakpoint
ALTER TABLE "media_files" ALTER COLUMN "kind" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."media_kind";--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('photo', 'document', 'other');--> statement-breakpoint
ALTER TABLE "media_files" ALTER COLUMN "kind" SET DATA TYPE "public"."media_kind" USING "kind"::"public"."media_kind";--> statement-breakpoint
DROP INDEX "media_files_patient_idx";--> statement-breakpoint
ALTER TABLE "media_files" ALTER COLUMN "service_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "media_files_service_idx" ON "media_files" USING btree ("tenant_id","service_id","kind");--> statement-breakpoint
ALTER TABLE "media_files" DROP COLUMN "patient_id";--> statement-breakpoint
ALTER TABLE "media_files" DROP COLUMN "taken_on";--> statement-breakpoint
ALTER TABLE "media_files" DROP COLUMN "body_area";--> statement-breakpoint
DROP TYPE "public"."consent_kind";--> statement-breakpoint
DROP TYPE "public"."consent_method";--> statement-breakpoint
DROP TYPE "public"."consent_status";