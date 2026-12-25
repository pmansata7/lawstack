import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getWorkspaceSidebarContext } from "@/lib/workspace/get-workspace-context";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isAdminRole } from "@/lib/evals/scoring";
import { formatRoleLabel } from "@/lib/workspace/product-guide";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const sidebarContext = await getWorkspaceSidebarContext(session.orgId);
  const authorized = isAdminRole(session.role);

  return (
    <WorkspaceShell
      orgName={session.orgName}
      orgType={session.orgType}
      email={session.email}
      role={session.role}
      caseCount={sidebarContext.caseCount}
      latestCase={sidebarContext.latestCase}
      aiReady={sidebarContext.aiReady}
    >
      {authorized ? (
        children
      ) : (
        <div className="mx-auto max-w-2xl p-6 sm:p-8">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5 text-navy-950">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <CardTitle>Admin access required</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-ink-600">
              <p>
                The Lawstack Admin area and Evaluation console are restricted to
                organization owners and administrators.
              </p>
              <p>
                Your current role in{" "}
                <span className="font-medium text-navy-950">
                  {session.orgName}
                </span>{" "}
                is{" "}
                <span className="font-medium text-navy-950">
                  {formatRoleLabel(session.role)}
                </span>
                .
              </p>
              <div className="pt-1">
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard">Return to workspace</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
