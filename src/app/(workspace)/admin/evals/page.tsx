import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isSuperAdminSession, SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { AdminEvalsView } from "@/components/admin/admin-evals-view";

export const metadata: Metadata = {
  title: "Evals — Admin — Lawstack",
  description:
    "Run and inspect deterministic and live AI evaluation suites for Lawstack.",
};

export const dynamic = "force-dynamic";

export default async function AdminEvalsPage({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(`${SUPER_ADMIN_PATH}/evals`)}`);
  }
  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
  }

  const { run } = await searchParams;
  const initialRunId =
    typeof run === "string" && run.length > 0 ? run : null;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <AdminEvalsView initialRunId={initialRunId} />
    </div>
  );
}