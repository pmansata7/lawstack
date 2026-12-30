-- Capture required client contact details (full name and phone alongside email) on client intake links.
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "client_name" TEXT;
ALTER TABLE "client_intake_links" ADD COLUMN IF NOT EXISTS "client_phone" TEXT;
