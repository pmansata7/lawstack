import dynamic from "next/dynamic";
import { LoginPageSkeleton } from "@/app/login/login-page-skeleton";

const LoginPageClient = dynamic(
  () => import("@/app/login/login-page-client"),
  { loading: () => <LoginPageSkeleton /> },
);

export default function LoginPage() {
  return <LoginPageClient />;
}