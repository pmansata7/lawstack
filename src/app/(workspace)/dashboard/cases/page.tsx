import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { MattersDirectoryView } from "@/components/dashboard/matters-directory-view";

export const metadata: Metadata = {
  title: "Matters — Lawstack",
  description:
    "Browse, search, and resume all litigation matters in your Lawstack organization.",
};

export default async function DashboardCasesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return <MattersDirectoryView orgName={session.orgName} />;
}