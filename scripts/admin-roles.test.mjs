import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  ACCESS_TIERS,
  accessTierSummaryForViewer,
  formatMemberAccessTierLabel,
  MAX_GRANOLA_KEY_LENGTH,
  canAccessSuperAdmin,
  canEditMemberRole,
  canInviteOrgMembers,
  canManageOrgMembers,
  canManageOrganization,
  canManageOwnGranolaKey,
  canManagePlatformApiKeys,
  canRemoveOrgMember,
  formatAccessTierLabel,
  formatOrgRoleDisplay,
  isEndUserRole,
  isOrgAdminRole,
  parseOrgInvitationInput,
  parsePersonalGranolaKeyPatch,
  resolveAccessTier,
} from "../src/lib/auth/roles.ts";
import { renderInviteUserEmail } from "../src/lib/email/templates.ts";

const SUPER_ADMIN_SESSION = {
  id: "user_super",
  email: "promeetmansata@gmail.com",
  role: "OWNER",
  isSuperAdmin: true,
};

const ORG_ADMIN_OWNER_SESSION = {
  id: "user_owner",
  email: "managing.partner@smithlaw.com",
  role: "OWNER",
  isSuperAdmin: false,
};

const ORG_ADMIN_SESSION = {
  id: "user_org_admin",
  email: "ops.admin@smithlaw.com",
  role: "ADMIN",
  isSuperAdmin: false,
};

const END_USER_LAWYER_SESSION = {
  id: "user_lawyer",
  email: "associate@smithlaw.com",
  role: "ATTORNEY",
  isSuperAdmin: false,
};

const END_USER_PARALEGAL_SESSION = {
  id: "user_paralegal",
  email: "paralegal@smithlaw.com",
  role: "PARALEGAL",
  isSuperAdmin: false,
};

const END_USER_VIEWER_SESSION = {
  id: "user_viewer",
  email: "viewer@smithlaw.com",
  role: "VIEWER",
  isSuperAdmin: false,
};

describe("3-tier access model (Super Admin, Org Admin, End User)", () => {
  it("defines the three canonical access tiers", () => {
    assert.deepEqual(ACCESS_TIERS, ["SUPER_ADMIN", "ORG_ADMIN", "END_USER"]);
    assert.equal(formatAccessTierLabel("SUPER_ADMIN"), "Super Admin");
    assert.equal(formatAccessTierLabel("ORG_ADMIN"), "Org Admin");
    assert.equal(formatAccessTierLabel("END_USER"), "End User");
  });

  it("hides Super Admin tier overview from everyone except the platform owner email", () => {
    const ownerSummary = accessTierSummaryForViewer(
      "promeetmansata@gmail.com",
    );
    assert.equal(ownerSummary.length, 3);
    assert.equal(ownerSummary[0]?.tier, "SUPER_ADMIN");

    const orgAdminSummary = accessTierSummaryForViewer(
      "managing.partner@smithlaw.com",
    );
    assert.equal(orgAdminSummary.length, 2);
    assert.ok(
      orgAdminSummary.every((item) => item.tier !== "SUPER_ADMIN"),
    );

    assert.equal(
      formatMemberAccessTierLabel(
        { accessTier: "SUPER_ADMIN", role: "OWNER" },
        "associate@smithlaw.com",
      ),
      "Org Admin",
    );
    assert.equal(
      formatMemberAccessTierLabel(
        { accessTier: "SUPER_ADMIN", role: "OWNER" },
        "promeetmansata@gmail.com",
      ),
      "Super Admin",
    );
  });

  it("classifies sessions accurately into SUPER_ADMIN, ORG_ADMIN, and END_USER", () => {
    assert.equal(resolveAccessTier(SUPER_ADMIN_SESSION), "SUPER_ADMIN");
    assert.equal(
      resolveAccessTier({
        email: "promeetmansata@gmail.com",
        role: "ATTORNEY",
        isSuperAdmin: true,
      }),
      "SUPER_ADMIN",
    );

    assert.equal(resolveAccessTier(ORG_ADMIN_OWNER_SESSION), "ORG_ADMIN");
    assert.equal(resolveAccessTier(ORG_ADMIN_SESSION), "ORG_ADMIN");

    assert.equal(resolveAccessTier(END_USER_LAWYER_SESSION), "END_USER");
    assert.equal(resolveAccessTier(END_USER_PARALEGAL_SESSION), "END_USER");
    assert.equal(resolveAccessTier(END_USER_VIEWER_SESSION), "END_USER");

    assert.equal(
      resolveAccessTier({
        email: "managing.partner@smithlaw.com",
        role: "OWNER",
        isSuperAdmin: true,
      }),
      "ORG_ADMIN",
    );
  });

  it("classifies org roles cleanly", () => {
    assert.equal(isOrgAdminRole("OWNER"), true);
    assert.equal(isOrgAdminRole("ADMIN"), true);
    assert.equal(isOrgAdminRole("ATTORNEY"), false);
    assert.equal(isOrgAdminRole("PARALEGAL"), false);
    assert.equal(isOrgAdminRole("VIEWER"), false);

    assert.equal(isEndUserRole("ATTORNEY"), true);
    assert.equal(isEndUserRole("PARALEGAL"), true);
    assert.equal(isEndUserRole("VIEWER"), true);
    assert.equal(isEndUserRole("ADMIN"), false);
    assert.equal(isEndUserRole("OWNER"), false);

    assert.equal(formatOrgRoleDisplay("OWNER"), "Org Admin");
    assert.equal(
      formatOrgRoleDisplay("OWNER", { includeOwnerSuffix: true }),
      "Org Admin (Owner)",
    );
    assert.equal(formatOrgRoleDisplay("ADMIN"), "Org Admin");
    assert.equal(formatOrgRoleDisplay("ATTORNEY"), "Lawyer");
    assert.equal(
      formatOrgRoleDisplay("ATTORNEY", { isSuperAdmin: true }),
      "Super Admin",
    );
  });
});

describe("permission matrix across Super Admin, Org Admin, and End User", () => {
  it("restricts platform API keys and /admin strictly to Super Admin (never Org Admin or End User)", () => {
    assert.equal(canManagePlatformApiKeys(SUPER_ADMIN_SESSION), true);
    assert.equal(canAccessSuperAdmin(SUPER_ADMIN_SESSION), true);

    assert.equal(canManagePlatformApiKeys(ORG_ADMIN_OWNER_SESSION), false);
    assert.equal(canManagePlatformApiKeys(ORG_ADMIN_SESSION), false);
    assert.equal(canAccessSuperAdmin(ORG_ADMIN_OWNER_SESSION), false);
    assert.equal(canAccessSuperAdmin(ORG_ADMIN_SESSION), false);

    assert.equal(canManagePlatformApiKeys(END_USER_LAWYER_SESSION), false);
    assert.equal(canAccessSuperAdmin(END_USER_LAWYER_SESSION), false);
  });

  it("allows Super Admin and Org Admin to manage org settings, invite users, and manage members", () => {
    for (const session of [
      SUPER_ADMIN_SESSION,
      ORG_ADMIN_OWNER_SESSION,
      ORG_ADMIN_SESSION,
    ]) {
      assert.equal(canManageOrganization(session), true);
      assert.equal(canInviteOrgMembers(session), true);
      assert.equal(canManageOrgMembers(session), true);
    }
  });

  it("lets lawyers and paralegals invite teammates but not manage roles; viewers cannot invite", () => {
    assert.equal(canInviteOrgMembers(END_USER_LAWYER_SESSION), true);
    assert.equal(canInviteOrgMembers(END_USER_PARALEGAL_SESSION), true);
    assert.equal(canInviteOrgMembers(END_USER_VIEWER_SESSION), false);

    for (const session of [
      END_USER_LAWYER_SESSION,
      END_USER_PARALEGAL_SESSION,
      END_USER_VIEWER_SESSION,
    ]) {
      assert.equal(canManageOrganization(session), false);
      assert.equal(canManageOrgMembers(session), false);
    }
  });

  it("allows Super Admin, Org Admin, and End User to update their own personal Granola key", () => {
    assert.equal(canManageOwnGranolaKey(SUPER_ADMIN_SESSION), true);
    assert.equal(canManageOwnGranolaKey(ORG_ADMIN_OWNER_SESSION), true);
    assert.equal(canManageOwnGranolaKey(ORG_ADMIN_SESSION), true);
    assert.equal(canManageOwnGranolaKey(END_USER_LAWYER_SESSION), true);
    assert.equal(canManageOwnGranolaKey(END_USER_PARALEGAL_SESSION), true);
    assert.equal(canManageOwnGranolaKey(END_USER_VIEWER_SESSION), true);
    assert.equal(canManageOwnGranolaKey(null), false);
  });
});

describe("parsePersonalGranolaKeyPatch", () => {
  it("accepts valid personal Granola keys and clear actions", () => {
    assert.deepEqual(
      parsePersonalGranolaKeyPatch({ granolaApiKey: "  grn_live_abc123  " }),
      {
        ok: true,
        data: { action: "set", granolaApiKey: "grn_live_abc123" },
      },
    );

    assert.deepEqual(
      parsePersonalGranolaKeyPatch({ clearGranolaApiKey: true }),
      {
        ok: true,
        data: { action: "clear" },
      },
    );
  });

  it("rejects empty, whitespace-containing, and overly long keys", () => {
    assert.equal(parsePersonalGranolaKeyPatch({ granolaApiKey: "" }).ok, false);
    assert.equal(
      parsePersonalGranolaKeyPatch({ granolaApiKey: "   " }).ok,
      false,
    );
    assert.equal(
      parsePersonalGranolaKeyPatch({ granolaApiKey: "grn key with spaces" }).ok,
      false,
    );
    assert.equal(
      parsePersonalGranolaKeyPatch({
        granolaApiKey: "g".repeat(MAX_GRANOLA_KEY_LENGTH + 1),
      }).ok,
      false,
    );
  });

  it("forbids platform API key fields and cross-user targeting", () => {
    for (const payload of [
      { apiKey: "sk-proj-123" },
      { provider: "openai", granolaApiKey: "grn_123" },
      { model: "gpt-4o", granolaApiKey: "grn_123" },
      { analysisModel: "claude-sonnet", granolaApiKey: "grn_123" },
      { draftingModel: "claude-opus", granolaApiKey: "grn_123" },
      { temperature: 0.2, granolaApiKey: "grn_123" },
      { clearApiKey: true },
      { organizationId: "org_other", granolaApiKey: "grn_123" },
      { userId: "user_other", granolaApiKey: "grn_123" },
    ]) {
      const result = parsePersonalGranolaKeyPatch(payload);
      assert.equal(result.ok, false);
      assert.equal(result.forbidden, true);
    }
  });
});

describe("parseOrgInvitationInput", () => {
  it("normalizes email and defaults role to ATTORNEY (End User · Lawyer)", () => {
    assert.deepEqual(
      parseOrgInvitationInput({ email: "  Counsel@Firm.COM " }),
      {
        ok: true,
        data: { email: "counsel@firm.com", role: "ATTORNEY" },
      },
    );
  });

  it("accepts Org Admin (ADMIN) and End User roles", () => {
    for (const role of ["ADMIN", "ATTORNEY", "PARALEGAL", "VIEWER"]) {
      const parsed = parseOrgInvitationInput({
        email: "member@firm.com",
        role,
      });
      assert.deepEqual(parsed, {
        ok: true,
        data: { email: "member@firm.com", role },
      });
    }
  });

  it("blocks non–Org Admins from inviting Org Admin (ADMIN) role", () => {
    assert.deepEqual(
      parseOrgInvitationInput(
        { email: "boss@firm.com", role: "ADMIN" },
        END_USER_LAWYER_SESSION,
      ),
      {
        ok: false,
        error: "Only Org Admins can invite another Org Admin.",
      },
    );
    assert.equal(
      parseOrgInvitationInput(
        { email: "boss@firm.com", role: "ADMIN" },
        ORG_ADMIN_SESSION,
      ).ok,
      true,
    );
  });

  it("rejects OWNER invites, invalid roles, and invalid emails", () => {
    assert.equal(
      parseOrgInvitationInput({ email: "boss@firm.com", role: "OWNER" }).ok,
      false,
    );
    assert.equal(
      parseOrgInvitationInput({ email: "boss@firm.com", role: "SUPER_ADMIN" })
        .ok,
      false,
    );
    assert.equal(
      parseOrgInvitationInput({ email: "not-an-email", role: "ATTORNEY" }).ok,
      false,
    );
  });
});

describe("member role & removal guards", () => {
  it("prevents End Users from changing roles or removing members", () => {
    assert.equal(
      canEditMemberRole({
        actorRole: "ATTORNEY",
        actorIsSuperAdmin: false,
        actorUserId: "u1",
        targetRole: "PARALEGAL",
        targetUserId: "u2",
        nextRole: "ADMIN",
        orgAdminCount: 2,
      }).ok,
      false,
    );

    assert.equal(
      canRemoveOrgMember({
        actorRole: "ATTORNEY",
        actorIsSuperAdmin: false,
        actorUserId: "u1",
        targetRole: "PARALEGAL",
        targetUserId: "u2",
        orgAdminCount: 2,
      }).ok,
      false,
    );
  });

  it("allows Org Admin to promote an End User to Org Admin and demote when another Org Admin remains", () => {
    assert.deepEqual(
      canEditMemberRole({
        actorRole: "ADMIN",
        actorIsSuperAdmin: false,
        actorUserId: "u_admin",
        targetRole: "ATTORNEY",
        targetUserId: "u_lawyer",
        nextRole: "ADMIN",
        orgAdminCount: 1,
      }),
      { ok: true, nextRole: "ADMIN" },
    );

    assert.deepEqual(
      canEditMemberRole({
        actorRole: "OWNER",
        actorIsSuperAdmin: false,
        actorUserId: "u_owner",
        targetRole: "ADMIN",
        targetUserId: "u_admin",
        nextRole: "ATTORNEY",
        orgAdminCount: 2,
      }),
      { ok: true, nextRole: "ATTORNEY" },
    );
  });

  it("prevents demoting or removing the last remaining Org Admin", () => {
    assert.equal(
      canEditMemberRole({
        actorRole: "OWNER",
        actorIsSuperAdmin: false,
        actorUserId: "u_owner",
        targetRole: "OWNER",
        targetUserId: "u_owner",
        nextRole: "ATTORNEY",
        orgAdminCount: 1,
      }).ok,
      false,
    );

    assert.equal(
      canRemoveOrgMember({
        actorRole: "OWNER",
        actorIsSuperAdmin: true,
        actorUserId: "u_super",
        targetRole: "OWNER",
        targetUserId: "u_owner",
        orgAdminCount: 1,
      }).ok,
      false,
    );
  });

  it("prevents non-owner ADMIN from modifying or removing an OWNER, and prevents self-removal", () => {
    assert.equal(
      canEditMemberRole({
        actorRole: "ADMIN",
        actorIsSuperAdmin: false,
        actorUserId: "u_admin",
        targetRole: "OWNER",
        targetUserId: "u_owner",
        nextRole: "ATTORNEY",
        orgAdminCount: 2,
      }).ok,
      false,
    );

    assert.equal(
      canRemoveOrgMember({
        actorRole: "ADMIN",
        actorIsSuperAdmin: false,
        actorUserId: "u_admin",
        targetRole: "OWNER",
        targetUserId: "u_owner",
        orgAdminCount: 2,
      }).ok,
      false,
    );

    assert.equal(
      canRemoveOrgMember({
        actorRole: "OWNER",
        actorIsSuperAdmin: false,
        actorUserId: "u_owner",
        targetRole: "OWNER",
        targetUserId: "u_owner",
        orgAdminCount: 2,
      }).ok,
      false,
    );
  });
});

describe("invitation email & RLS security invariants", () => {
  it("renders role label in branded workspace invitation emails", () => {
    const rendered = renderInviteUserEmail({
      actionUrl: "https://lawstack.app/invite/abc123",
      orgName: "Smith & Associates",
      inviterEmail: "partner@smithlaw.com",
      roleLabel: "End User · Lawyer",
      recipientEmail: "associate@smithlaw.com",
      siteUrl: "https://lawstack.app",
    });

    assert.ok(rendered.subject.includes("Smith & Associates"));
    assert.ok(rendered.html.includes("End User · Lawyer"));
    assert.ok(rendered.html.includes("https://lawstack.app/invite/abc123"));
  });

  it("enforces RLS on user_integrations (per-user), org_invitations (org admin + super admin), and ai_settings (super admin)", () => {
    const rlsPath = path.resolve(process.cwd(), "supabase/rls-policies.sql");
    const rls = fs.readFileSync(rlsPath, "utf-8");

    assert.ok(
      rls.includes("ALTER TABLE user_integrations ENABLE ROW LEVEL SECURITY"),
    );
    assert.ok(rls.includes("users_can_read_own_integrations"));
    assert.ok(
      rls.includes("ALTER TABLE org_invitations ENABLE ROW LEVEL SECURITY"),
    );
    assert.ok(rls.includes("org_admins_can_manage_org_invitations"));
    assert.ok(rls.includes("super_admin_can_manage_ai_settings"));
  });
});
