import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { firmIntakeAbsoluteUrl } from "@/lib/client-intake/firm-intake-url";
import { headers } from "next/headers";
import { ClientIntakeInbox } from "@/components/client-intake/client-intake-inbox";
import { listClientIntakeInboxLinks } from "@/lib/client-intake/inbox-links";

export const metadata: Metadata = {
  title: "Client intakes — Lawstack",
  description:
    "Track intake invitations and completed client submissions from lawyer invites and your public firm link.",
};

type PageProps = {
  searchParams: Promise<{ caseId?: string }>;
};

export default async function ClientIntakeInboxPage({ searchParams }: PageProps) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { caseId: filterCaseId } = await searchParams;

  const [org, headerStore] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: session.orgId },
      select: { intakeSlug: true, publicIntakeEnabled: true },
    }),
    headers(),
  ]);

  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${proto}://${host}` : undefined;

  const firmUrl =
    org?.intakeSlug && org.publicIntakeEnabled
      ? firmIntakeAbsoluteUrl(org.intakeSlug, origin)
      : null;

  const initialLinks = origin
    ? await listClientIntakeInboxLinks(session.orgId, origin, {
        caseId: filterCaseId,
      })
    : [];

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <p className="section-kicker">Workspace</p>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">Client intakes</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          <strong className="font-medium text-navy-950">Invitations</strong> are outstanding client
          intake links. <strong className="font-medium text-navy-950">Submitted</strong> entries
          created or updated a matter when the client finished. Configure your{" "}
          <Link href="/settings" className="font-medium underline">
            public firm intake link
          </Link>{" "}
          in Organization settings.
        </p>
        {firmUrl && (
          <p className="mt-3 text-xs text-muted-foreground">
            Public firm link:{" "}
            <span className="break-all font-mono text-ink-700">{firmUrl}</span>
          </p>
        )}
      </div>

      <ClientIntakeInbox
        key={filterCaseId ?? "all"}
        filterCaseId={filterCaseId ?? null}
        firmUrl={firmUrl}
        initialLinks={initialLinks}
      />
    </div>
  );
}