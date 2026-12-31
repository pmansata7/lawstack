-- Require an emailed one-time code to reopen an intake after its tab has been closed.
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "access_started_at" TIMESTAMP(3);
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "access_key" TEXT;
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "access_code_hash" TEXT;
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "access_code_expires_at" TIMESTAMP(3);
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "access_code_sent_at" TIMESTAMP(3);
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "access_code_attempts" INTEGER NOT NULL DEFAULT 0;

-- Existing links with a client email have already been shared, so treat them as started.
UPDATE "client_intake_links"
SET "access_started_at" = "updated_at"
WHERE "access_started_at" IS NULL
  AND "client_email" IS NOT NULL;
