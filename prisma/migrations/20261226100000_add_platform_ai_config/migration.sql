-- CreateTable (idempotent in case Supabase SQL migration ran first)
CREATE TABLE IF NOT EXISTS "platform_ai_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "default_provider" TEXT,
    "default_model" TEXT,
    "openai_api_key" TEXT,
    "openrouter_api_key" TEXT,
    "anthropic_api_key" TEXT,
    "aws_access_key_id" TEXT,
    "aws_secret_access_key" TEXT,
    "aws_region" TEXT,
    "granola_api_key" TEXT,
    "updated_by_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_ai_config_pkey" PRIMARY KEY ("id")
);
