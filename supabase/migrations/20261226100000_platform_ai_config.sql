-- Super-admin editable platform AI configuration with strict super-admin RLS
CREATE TABLE IF NOT EXISTS platform_ai_config (
    id TEXT PRIMARY KEY DEFAULT 'default',
    default_provider TEXT,
    default_model TEXT,
    openai_api_key TEXT,
    openrouter_api_key TEXT,
    anthropic_api_key TEXT,
    aws_access_key_id TEXT,
    aws_secret_access_key TEXT,
    aws_region TEXT,
    granola_api_key TEXT,
    updated_by_email TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE platform_ai_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_can_manage_platform_ai_config" ON platform_ai_config;
CREATE POLICY "super_admin_can_manage_platform_ai_config" ON platform_ai_config
  FOR ALL USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'promeetmansata@gmail.com'
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'promeetmansata@gmail.com'
  );
