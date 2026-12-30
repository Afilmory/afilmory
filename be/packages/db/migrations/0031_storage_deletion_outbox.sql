CREATE TABLE "storage_deletion_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"storage_provider" text NOT NULL,
	"provider_key" text NOT NULL,
	"object_kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"photo_id" text,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"next_attempt_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_storage_deletion_outbox_due" ON "storage_deletion_outbox" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "idx_storage_deletion_outbox_tenant_key" ON "storage_deletion_outbox" USING btree ("tenant_id","storage_key");