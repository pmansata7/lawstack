ALTER TABLE client_intake_links ADD COLUMN IF NOT EXISTS client_email TEXT;

CREATE INDEX IF NOT EXISTS client_intake_links_org_client_email_case_idx
  ON client_intake_links (organization_id, client_email, case_id);