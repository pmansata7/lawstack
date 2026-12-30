import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getVerifiedSupabaseClaims,
  type VerifiedSupabaseUser,
} from "@/lib/supabase/verify-claims";

export async function getRequestUser(
  req: NextRequest,
  expectedUserId?: string,
): Promise<VerifiedSupabaseUser | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();

  const authHeader = req.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const accessToken = authHeader.slice(7);
    const user = await getVerifiedSupabaseClaims(supabase, accessToken);
    if (user && (!expectedUserId || user.id === expectedUserId)) {
      return user;
    }
  }

  const user = await getVerifiedSupabaseClaims(supabase);

  if (user && (!expectedUserId || user.id === expectedUserId)) {
    return user;
  }

  return null;
}
