ALTER TABLE "client_intake_links"
ADD COLUMN IF NOT EXISTS "upload_matter_provisioned_at" TIMESTAMPTZ;