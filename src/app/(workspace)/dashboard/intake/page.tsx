import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/badge";
import { firmIntakeAbsoluteUrl } from "@/lib/client-intake/firm-intake-url";
import { headers } from "next/headers";

export const metadata: Metadata = {
  title: "Client intake inbox — Lawstack",
  description:
    "Review completed client-submitted intakes from your public firm link and per-matter links.",
};

export default async function ClientIntakeInboxPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [org, links, headerStore] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: session.orgId },
      select: { intakeSlug: true, publicIntakeEnabled: true },
    }),
    prisma.clientIntakeLink.findMany({
      where: { organizationId: session.orgId, status: "COMPLETED" },
      orderBy: [{ completedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 100,
      include: {
        case: { select: { id: true, title: true } },
      },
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

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="mb-6 sm:mb-8">
        <p className="section-kicker">Workspace</p>
        <h1 className="heading-display mt-1.5 text-[26px] sm:text-[32px]">Client intake inbox</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Completed submissions from your{" "}
          <Link href="/settings" className="font-medium underline">
            public firm intake link
          </Link>{" "}
          and lawyer-created client links. Completed public intakes create a new matter automatically.
        </p>
        {firmUrl && (
          <p className="mt-3 text-xs text-muted-foreground">
            Firm link: <span className="break-all font-mono text-ink-700">{firmUrl}</span>
          </p>
        )}
      </div>

      {links.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-5 py-12 text-center text-sm text-muted-foreground sm:px-6 sm:py-16">
          No completed client intakes yet. Share your firm link from Organization settings or create
          a per-matter link from a matter.
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {links.map((link) => (
            <li
              key={link.id}
              className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium text-navy-950">
                    {link.label ||
                      link.case?.title ||
                      (link.source === "FIRM_PORTAL" ? "Firm website intake" : "Client intake")}
                  </p>
                  <Badge variant="secondary">Submitted</Badge>
                  {link.source === "FIRM_PORTAL" && (
                    <Badge variant="outline" className="text-xs">
                      Public link
                    </Badge>
                  )}
                </div>
                <p className="break-words text-xs text-muted-foreground">
                  Submitted {(link.completedAt ?? link.updatedAt).toLocaleString()}
                  {link.case && (
                    <>
                      {" · "}
                      <Link href={`/cases/${link.case.id}/facts`} className="underline">
                        {link.case.title}
                      </Link>
                    </>
                  )}
                </p>
              </div>
              {link.case && (
                <div className="flex shrink-0 flex-wrap gap-3 text-xs">
                  <Link href={`/cases/${link.case.id}/facts`} className="py-1 font-medium underline">
                    Review matter
                  </Link>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}