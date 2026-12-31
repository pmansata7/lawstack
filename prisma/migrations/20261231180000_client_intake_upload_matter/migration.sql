-- Allow provisioning a matter during active client intake for document uploads.
ALTER TABLE "client_intake_links"
ADD COLUMN IF NOT EXISTS "upload_matter_provisioned_at" TIMESTAMP(3);