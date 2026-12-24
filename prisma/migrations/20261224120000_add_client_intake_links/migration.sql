-- CreateEnum
CREATE TYPE "ClientIntakeLinkStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "client_intake_links" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "case_id" TEXT,
    "token" TEXT NOT NULL,
    "label" TEXT,
    "party_role" "PartyRole" NOT NULL DEFAULT 'PLAINTIFF',
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "status" "ClientIntakeLinkStatus" NOT NULL DEFAULT 'PENDING',
    "created_by_user_id" TEXT NOT NULL,
    "created_by_email" TEXT NOT NULL,
    "prefill" JSONB,
    "intake_messages" JSONB NOT NULL DEFAULT '[]',
    "intake_pending_questions" JSONB,
    "intake_coverage" JSONB,
    "intake_phase" TEXT NOT NULL DEFAULT 'active',
    "accumulated_intake" JSONB,
    "evidence_needs" JSONB,
    "last_accessed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_intake_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_intake_links_token_key" ON "client_intake_links"("token");

-- CreateIndex
CREATE INDEX "client_intake_links_organization_id_idx" ON "client_intake_links"("organization_id");

-- CreateIndex
CREATE INDEX "client_intake_links_case_id_idx" ON "client_intake_links"("case_id");

-- AddForeignKey
ALTER TABLE "client_intake_links" ADD CONSTRAINT "client_intake_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_intake_links" ADD CONSTRAINT "client_intake_links_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;