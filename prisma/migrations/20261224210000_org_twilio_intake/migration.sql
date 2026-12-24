-- Per-firm Twilio credentials for phone intake (optional; stored like AI keys at app layer)
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "twilio_account_sid" TEXT,
  ADD COLUMN IF NOT EXISTS "twilio_auth_token" TEXT,
  ADD COLUMN IF NOT EXISTS "twilio_phone_number" TEXT;