import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SUPER_ADMIN_PATH, isSuperAdminSession } from "@/lib/auth/super-admin";

export default async function AiSettingsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  if (isSuperAdminSession(session)) {
    redirect(SUPER_ADMIN_PATH);
  }

  redirect("/dashboard");
}
