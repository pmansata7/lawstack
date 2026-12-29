-- Composite indexes matching hot workspace, case, intake, settings, and admin query patterns.
-- Idempotent (IF NOT EXISTS) so both Supabase SQL push and Prisma migrate deploy succeed cleanly.
-- Rollback: safe to revert via `DROP INDEX IF EXISTS "<index_name>";` for each index below (no table or data changes).

CREATE INDEX IF NOT EXISTS "collaborations_user_id_case_id_idx"
  ON "collaborations" ("user_id", "case_id");

CREATE INDEX IF NOT EXISTS "collaborations_case_id_created_at_idx"
  ON "collaborations" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "cases_organization_id_updated_at_idx"
  ON "cases" ("organization_id", "updated_at");

CREATE INDEX IF NOT EXISTS "cases_organization_id_created_at_idx"
  ON "cases" ("organization_id", "created_at");

CREATE INDEX IF NOT EXISTS "facts_case_id_created_at_idx"
  ON "facts" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "evidence_case_id_created_at_idx"
  ON "evidence" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "timeline_entries_case_id_date_idx"
  ON "timeline_entries" ("case_id", "date");

CREATE INDEX IF NOT EXISTS "witnesses_case_id_created_at_idx"
  ON "witnesses" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "damages_case_id_created_at_idx"
  ON "damages" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "legal_analyses_case_id_created_at_idx"
  ON "legal_analyses" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "drafts_case_id_created_at_idx"
  ON "drafts" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "comments_draft_id_created_at_idx"
  ON "comments" ("draft_id", "created_at");

CREATE INDEX IF NOT EXISTS "case_transcripts_case_id_recorded_at_created_at_idx"
  ON "case_transcripts" ("case_id", "recorded_at", "created_at");

CREATE INDEX IF NOT EXISTS "case_tasks_case_id_status_created_at_idx"
  ON "case_tasks" ("case_id", "status", "created_at");

CREATE INDEX IF NOT EXISTS "client_intake_links_organization_id_completed_at_updated_at_idx"
  ON "client_intake_links" ("organization_id", "completed_at", "updated_at");

CREATE INDEX IF NOT EXISTS "client_intake_links_organization_id_created_at_idx"
  ON "client_intake_links" ("organization_id", "created_at");

CREATE INDEX IF NOT EXISTS "eval_runs_organization_id_status_created_at_idx"
  ON "eval_runs" ("organization_id", "status", "created_at");

CREATE INDEX IF NOT EXISTS "org_members_organization_id_created_at_idx"
  ON "org_members" ("organization_id", "created_at");

CREATE INDEX IF NOT EXISTS "org_invitations_organization_id_created_at_idx"
  ON "org_invitations" ("organization_id", "created_at");

CREATE INDEX IF NOT EXISTS "firm_templates_organization_id_draft_type_idx"
  ON "firm_templates" ("organization_id", "draft_type");

CREATE INDEX IF NOT EXISTS "firm_templates_organization_id_is_default_updated_at_idx"
  ON "firm_templates" ("organization_id", "is_default", "updated_at");
