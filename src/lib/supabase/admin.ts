import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { getSupabaseConfig } from "@/lib/supabase/config";

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(getSupabaseConfig() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

let cachedAdminClient: {
  cacheKey: string;
  client: ReturnType<typeof createClient<Database>>;
} | null = null;

export function createSupabaseAdminClient() {
  const config = getSupabaseConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!config || !serviceRoleKey) {
    throw new Error(
      "Supabase admin is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  const cacheKey = `${config.url}\0${serviceRoleKey}`;
  if (cachedAdminClient?.cacheKey === cacheKey) {
    return cachedAdminClient.client;
  }

  const client = createClient<Database>(config.url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedAdminClient = { cacheKey, client };
  return client;
}