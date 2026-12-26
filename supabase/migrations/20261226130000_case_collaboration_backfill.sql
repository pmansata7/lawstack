-- One-time backfill: matters that predated per-case ACLs were implicitly visible
-- to every org member. Grant collaboration rows for existing members on those
-- matters only. New invites after this migration are not included automatically.

INSERT INTO collaborations (id, case_id, user_id, email, permission, created_at)
SELECT
  'b' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  c.id,
  m.user_id,
  m.email,
  'edit',
  NOW()
FROM cases c
INNER JOIN org_members m ON m.organization_id = c.organization_id
WHERE NOT EXISTS (
  SELECT 1 FROM collaborations col WHERE col.case_id = c.id
)
ON CONFLICT (case_id, user_id) DO NOTHING;