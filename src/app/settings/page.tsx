import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OrgPublicIntakeSettings } from "@/components/settings/org-public-intake-settings";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) return null;

  const org = await prisma.organization.findUnique({
    where: { id: session.orgId },
    select: {
      name: true,
      type: true,
      intakeSlug: true,
      publicIntakeEnabled: true,
      members: true,
    },
  });

  if (!org) return null;

  return (
    <div className="mx-auto max-w-4xl p-6 sm:p-8">
      <div className="mb-8">
        <p className="section-kicker">Configure</p>
        <h1 className="heading-display mt-1.5 text-[28px] sm:text-[32px]">
          Organization
        </h1>
        <p className="mt-1.5 text-[14.5px] text-ink-600">
          Manage your organization and account details.
        </p>
      </div>

      <div className="max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Organization</CardTitle>
            <CardDescription>Your organization details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{org.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Type</span>
              <Badge variant="secondary">
                {org.type === "LAW_FIRM"
                  ? "Law Firm"
                  : org.type === "IN_HOUSE"
                    ? "In-House Legal"
                    : "Court"}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Members</span>
              <span className="font-medium">{org.members.length}</span>
            </div>
          </CardContent>
        </Card>

        <OrgPublicIntakeSettings initialSlug={org.intakeSlug} />

        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Your account information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{session.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Role</span>
              <Badge variant="secondary">{session.role}</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
