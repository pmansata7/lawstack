-- Client intake links: accessed only via Prisma (service role). No direct client RLS access.
CREATE TYPE "ClientIntakeLinkStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');

CREATE TABLE IF NOT EXISTS client_intake_links (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    case_id TEXT REFERENCES cases(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    label TEXT,
    party_role "PartyRole" NOT NULL DEFAULT 'PLAINTIFF',
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    status "ClientIntakeLinkStatus" NOT NULL DEFAULT 'PENDING',
    created_by_user_id TEXT NOT NULL,
    created_by_email TEXT NOT NULL,
    prefill JSONB,
    intake_messages JSONB NOT NULL DEFAULT '[]',
    intake_pending_questions JSONB,
    intake_coverage JSONB,
    intake_phase TEXT NOT NULL DEFAULT 'active',
    accumulated_intake JSONB,
    evidence_needs JSONB,
    last_accessed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS client_intake_links_organization_id_idx ON client_intake_links(organization_id);
CREATE INDEX IF NOT EXISTS client_intake_links_case_id_idx ON client_intake_links(case_id);

ALTER TABLE client_intake_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_can_read_client_intake_links" ON client_intake_links;
CREATE POLICY "members_can_read_client_intake_links" ON client_intake_links
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM org_members m
      WHERE m.organization_id = client_intake_links.organization_id
        AND m.user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "members_can_modify_client_intake_links" ON client_intake_links;
CREATE POLICY "members_can_modify_client_intake_links" ON client_intake_links
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM org_members m
      WHERE m.organization_id = client_intake_links.organization_id
        AND m.user_id = auth.uid()::text
    )
  );