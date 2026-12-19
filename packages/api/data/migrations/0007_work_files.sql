ALTER TABLE "media_files" ALTER COLUMN "service_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "work_id" uuid;--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."works"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_files_work_idx" ON "media_files" USING btree ("tenant_id","work_id");--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_one_owner" CHECK (num_nonnulls("media_files"."service_id", "media_files"."work_id") <= 1);