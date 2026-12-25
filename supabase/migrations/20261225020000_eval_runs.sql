-- Admin evaluation runs and per-case results with org-scoped admin RLS
DO $$ BEGIN
    CREATE TYPE "EvalRunStatus" AS ENUM ('RUNNING', 'PASSED', 'FAILED', 'ERROR');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS eval_runs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    triggered_by_user_id TEXT,
    triggered_by_email TEXT,
    source TEXT NOT NULL DEFAULT 'admin_ui',
    mode TEXT NOT NULL DEFAULT 'deterministic',
    status "EvalRunStatus" NOT NULL DEFAULT 'RUNNING',
    suite_filter TEXT,
    provider TEXT,
    model TEXT,
    total_cases INTEGER NOT NULL DEFAULT 0,
    passed_cases INTEGER NOT NULL DEFAULT 0,
    failed_cases INTEGER NOT NULL DEFAULT 0,
    skipped_cases INTEGER NOT NULL DEFAULT 0,
    pass_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
    avg_score DOUBLE PRECISION NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    summary JSONB,
    error_message TEXT,
    started_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS eval_case_results (
    id TEXT PRIMARY KEY,
    eval_run_id TEXT NOT NULL REFERENCES eval_runs(id) ON DELETE CASCADE,
    suite_id TEXT NOT NULL,
    suite_name TEXT NOT NULL,
    case_id TEXT NOT NULL,
    case_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'deterministic',
    passed BOOLEAN NOT NULL,
    skipped BOOLEAN NOT NULL DEFAULT false,
    score DOUBLE PRECISION NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    assertions JSONB NOT NULL DEFAULT '[]',
    input JSONB,
    output JSONB,
    error TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS eval_runs_organization_id_created_at_idx ON eval_runs(organization_id, created_at);
CREATE INDEX IF NOT EXISTS eval_runs_organization_id_status_idx ON eval_runs(organization_id, status);
CREATE INDEX IF NOT EXISTS eval_case_results_eval_run_id_idx ON eval_case_results(eval_run_id);
CREATE INDEX IF NOT EXISTS eval_case_results_suite_id_case_id_idx ON eval_case_results(suite_id, case_id);

ALTER TABLE eval_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_case_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins_can_read_eval_runs" ON eval_runs;
CREATE POLICY "admins_can_read_eval_runs" ON eval_runs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM org_members m
      WHERE m.organization_id = eval_runs.organization_id
        AND m.user_id = auth.uid()::text
        AND m.role IN ('OWNER', 'ADMIN')
    )
  );

DROP POLICY IF EXISTS "admins_can_modify_eval_runs" ON eval_runs;
CREATE POLICY "admins_can_modify_eval_runs" ON eval_runs
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM org_members m
      WHERE m.organization_id = eval_runs.organization_id
        AND m.user_id = auth.uid()::text
        AND m.role IN ('OWNER', 'ADMIN')
    )
  );

DROP POLICY IF EXISTS "admins_can_read_eval_case_results" ON eval_case_results;
CREATE POLICY "admins_can_read_eval_case_results" ON eval_case_results
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM eval_runs r
      JOIN org_members m ON m.organization_id = r.organization_id
      WHERE r.id = eval_case_results.eval_run_id
        AND m.user_id = auth.uid()::text
        AND m.role IN ('OWNER', 'ADMIN')
    )
  );

DROP POLICY IF EXISTS "admins_can_modify_eval_case_results" ON eval_case_results;
CREATE POLICY "admins_can_modify_eval_case_results" ON eval_case_results
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM eval_runs r
      JOIN org_members m ON m.organization_id = r.organization_id
      WHERE r.id = eval_case_results.eval_run_id
        AND m.user_id = auth.uid()::text
        AND m.role IN ('OWNER', 'ADMIN')
    )
  );
