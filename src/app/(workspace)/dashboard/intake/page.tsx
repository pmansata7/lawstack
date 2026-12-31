import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { ClientIntakeInbox } from "@/components/client-intake/client-intake-inbox";
import { IntakeFirmUrlLine } from "@/components/client-intake/intake-firm-url-line";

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

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <p className="section-kicker">Workspace</p>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">Client intakes</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          <strong className="font-medium text-navy-950">Invitations</strong> are intake links
          initiated by your firm. <strong className="font-medium text-navy-950">Submitted</strong>{" "}
          entries appear once a client finishes and submits all details (from a firm invite or your{" "}
          <Link href="/settings" className="font-medium underline">
            public firm intake link
          </Link>{" "}
          in Organization settings).
        </p>
        <IntakeFirmUrlLine />
      </div>

      <ClientIntakeInbox
        key={filterCaseId ?? "all"}
        filterCaseId={filterCaseId ?? null}
        initialLinks={undefined}
      />
    </div>
  );
}