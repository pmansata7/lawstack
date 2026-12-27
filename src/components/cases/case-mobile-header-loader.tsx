import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getCaseShellForSession } from "@/lib/cases/get-case-for-org";
import { Logo } from "@/components/brand/logo";

export async function CaseMobileHeaderLoader({ caseId }: { caseId: string }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const caseData = await getCaseShellForSession(session, caseId);
  if (!caseData) redirect("/dashboard");

  return (
    <div className="flex w-full items-center justify-between gap-2">
      <Logo href="/dashboard" showWordmark={false} className="shrink-0" />
      <p className="min-w-0 flex-1 truncate text-center font-heading text-[13.5px] font-semibold text-navy-950">
        {caseData.title}
      </p>
      <Link
        href="/dashboard"
        prefetch
        className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-ink-700 shadow-2xs ring-1 ring-navy-950/[0.06] hover:text-navy-950"
      >
        Matters
      </Link>
    </div>
  );
}