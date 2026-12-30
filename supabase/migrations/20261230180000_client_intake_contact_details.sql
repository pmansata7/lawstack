ALTER TABLE client_intake_links ADD COLUMN IF NOT EXISTS client_name TEXT;
ALTER TABLE client_intake_links ADD COLUMN IF NOT EXISTS client_phone TEXT;
