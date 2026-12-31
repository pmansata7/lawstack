ALTER TABLE client_intake_links ADD COLUMN IF NOT EXISTS public_link_email_sent_at TIMESTAMP(3);
ALTER TABLE client_intake_links ADD COLUMN IF NOT EXISTS expiry_warning_sent_at TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS client_intake_links_source_status_expires_at_idx
  ON client_intake_links (source, status, expires_at);

UPDATE client_intake_links
SET expires_at = created_at + INTERVAL '30 days'
WHERE source = 'FIRM_PORTAL'
  AND status <> 'COMPLETED'
  AND case_id IS NULL
  AND expires_at IS NULL;
