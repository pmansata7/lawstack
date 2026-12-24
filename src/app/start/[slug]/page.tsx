import { headers } from "next/headers";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PublicIntakeFlow } from "@/components/client-intake/public-intake-flow";
import {
  FIRM_INTAKE_COOKIE,
  firmIntakeCookieOptions,
  getOrganizationForPublicFirmIntake,
  readFirmIntakeCookieToken,
  resolveFirmIntakeTokenForOrg,
} from "@/lib/client-intake/firm-intake-session";

export const metadata = {
  title: "Start intake — Lawstack",
  description: "Tell your law firm what happened — secure client intake.",
};

function clientIpFromHeaders(headerStore: Headers): string {
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerStore.get("x-real-ip") ??
    "unknown"
  );
}

export default async function FirmPublicIntakePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const org = await getOrganizationForPublicFirmIntake(slug);
  if (!org) notFound();

  const headerStore = await headers();
  const existingToken = await readFirmIntakeCookieToken();

  let token: string;
  try {
    token = await resolveFirmIntakeTokenForOrg(org, {
      clientIp: clientIpFromHeaders(headerStore),
      existingToken,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "rate_limited") {
      return (
        <div className="mx-auto max-w-lg px-6 py-24 text-center">
          <h1 className="font-heading text-2xl font-semibold text-navy-950">Please try again later</h1>
          <p className="mt-3 text-sm text-ink-600">
            Too many new intake sessions were started from your network. Wait a bit and refresh, or call
            your firm directly.
          </p>
        </div>
      );
    }
    throw error;
  }

  const jar = await cookies();
  if (jar.get(FIRM_INTAKE_COOKIE)?.value !== token) {
    jar.set(FIRM_INTAKE_COOKIE, token, firmIntakeCookieOptions());
  }

  return <PublicIntakeFlow token={token} />;
}