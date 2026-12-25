"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import Link from "next/link";

export function IntegrationsPanel({
  isSuperAdmin = false,
}: {
  isSuperAdmin?: boolean;
}) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Granola</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {isSuperAdmin ? (
            <>
              Manage Granola API keys in{" "}
              <Link href={SUPER_ADMIN_PATH} className="font-medium underline">
                Super Admin
              </Link>{" "}
              to import meeting transcripts directly into matters.
            </>
          ) : (
            <>
              Upload Granola JSON exports directly inside any matter under{" "}
              <span className="font-medium">Facts &amp; Evidence → Transcripts</span>,
              or contact your Lawstack administrator to enable live Granola sync.
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Clio &amp; MyCase</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          OAuth connectors are not live yet. From Review &amp; File, use{" "}
          <span className="font-medium">Push to Clio / MyCase</span> to preview
          the export payload Lawstack will send once connected.
        </CardContent>
      </Card>
    </div>
  );
}
