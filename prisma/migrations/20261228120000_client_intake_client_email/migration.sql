-- Store client email on lawyer-created invites for deduplication and inbox display.
ALTER TABLE "client_intake_links" ADD COLUMN "client_email" TEXT;

CREATE INDEX "client_intake_links_org_client_email_case_idx"
  ON "client_intake_links" ("organization_id", "client_email", "case_id");