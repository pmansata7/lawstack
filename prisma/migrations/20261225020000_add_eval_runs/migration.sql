-- CreateEnum (idempotent in case Supabase SQL migration ran first)
DO $$ BEGIN
    CREATE TYPE "EvalRunStatus" AS ENUM ('RUNNING', 'PASSED', 'FAILED', 'ERROR');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "eval_runs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "triggered_by_user_id" TEXT,
    "triggered_by_email" TEXT,
    "source" TEXT NOT NULL DEFAULT 'admin_ui',
    "mode" TEXT NOT NULL DEFAULT 'deterministic',
    "status" "EvalRunStatus" NOT NULL DEFAULT 'RUNNING',
    "suite_filter" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "total_cases" INTEGER NOT NULL DEFAULT 0,
    "passed_cases" INTEGER NOT NULL DEFAULT 0,
    "failed_cases" INTEGER NOT NULL DEFAULT 0,
    "skipped_cases" INTEGER NOT NULL DEFAULT 0,
    "pass_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avg_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "summary" JSONB,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eval_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "eval_case_results" (
    "id" TEXT NOT NULL,
    "eval_run_id" TEXT NOT NULL,
    "suite_id" TEXT NOT NULL,
    "suite_name" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "case_name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'deterministic',
    "passed" BOOLEAN NOT NULL,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "assertions" JSONB NOT NULL DEFAULT '[]',
    "input" JSONB,
    "output" JSONB,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eval_case_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "eval_runs_organization_id_created_at_idx" ON "eval_runs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "eval_runs_organization_id_status_idx" ON "eval_runs"("organization_id", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "eval_case_results_eval_run_id_idx" ON "eval_case_results"("eval_run_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "eval_case_results_suite_id_case_id_idx" ON "eval_case_results"("suite_id", "case_id");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "eval_case_results" ADD CONSTRAINT "eval_case_results_eval_run_id_fkey" FOREIGN KEY ("eval_run_id") REFERENCES "eval_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
