import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { isSuperAdminSession, SUPER_ADMIN_PATH } from "@/lib/auth/super-admin";
import { AdminSubNav } from "@/components/admin/admin-sub-nav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(SUPER_ADMIN_PATH)}`);
  }

  if (!isSuperAdminSession(session)) {
    redirect("/dashboard");
  }

  return (
    <>
      <AdminSubNav />
      {children}
    </>
  );
}
