-- Super-admin configurable integrations (voice, email, Twilio)
-- Rollback (dev only): DROP COLUMN each added column on platform_ai_config
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_voice_provider" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_cartesia_model" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_cartesia_stt_model" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_cartesia_voice_id" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_cartesia_api_version" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_openai_tts_model" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "intake_openai_tts_voice" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "resend_api_key" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "email_from" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "email_reply_to" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "supabase_auth_hook_secret" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "twilio_account_sid" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "twilio_auth_token" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "twilio_phone_number" TEXT;
ALTER TABLE "platform_ai_config" ADD COLUMN "twilio_webhook_base_url" TEXT;