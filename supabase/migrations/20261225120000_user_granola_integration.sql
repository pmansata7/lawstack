-- Per-user integrations (Granola personal API key) with strict per-user RLS
CREATE TABLE IF NOT EXISTS user_integrations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    granola_api_key TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS user_integrations_user_id_key
    ON user_integrations(user_id);

ALTER TABLE user_integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_can_read_own_integrations" ON user_integrations;
CREATE POLICY "users_can_read_own_integrations" ON user_integrations
  FOR SELECT USING (user_id = auth.uid()::text);

DROP POLICY IF EXISTS "users_can_insert_own_integrations" ON user_integrations;
CREATE POLICY "users_can_insert_own_integrations" ON user_integrations
  FOR INSERT WITH CHECK (user_id = auth.uid()::text);

DROP POLICY IF EXISTS "users_can_update_own_integrations" ON user_integrations;
CREATE POLICY "users_can_update_own_integrations" ON user_integrations
  FOR UPDATE USING (user_id = auth.uid()::text)
  WITH CHECK (user_id = auth.uid()::text);

DROP POLICY IF EXISTS "users_can_delete_own_integrations" ON user_integrations;
CREATE POLICY "users_can_delete_own_integrations" ON user_integrations
  FOR DELETE USING (user_id = auth.uid()::text);
