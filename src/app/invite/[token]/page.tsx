import type { Metadata } from "next";
import { getPublicInvitationByToken } from "@/lib/auth/invitations";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AcceptInviteCard } from "@/components/auth/accept-invite-card";

export const metadata: Metadata = {
  title: "Workspace Invitation · Lawstack",
  description: "Accept your invitation to join a Lawstack organization.",
};

export const dynamic = "force-dynamic";

export default async function InviteAcceptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invitation = await getPublicInvitationByToken(token);

  let signedInEmail: string | null = null;
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      signedInEmail = user?.email ?? null;
    } catch {
      signedInEmail = null;
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-paper px-4 py-8">
      <AcceptInviteCard
        token={token}
        invitation={invitation}
        signedInEmail={signedInEmail}
      />
    </div>
  );
}
