import { NextResponse } from "next/server";

const RPC_PATH = "/rest/v1/rpc/infrastructure_heartbeat_touch";

/** Vercel Cron: GET with Authorization: Bearer CRON_SECRET */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (secret && auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const baseUrl = (
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  )?.replace(/\/$/, "");
  const anonKey =
    process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!baseUrl || !anonKey) {
    return NextResponse.json(
      { error: "Missing SUPABASE_URL or SUPABASE_ANON_KEY" },
      { status: 500 },
    );
  }

  const res = await fetch(`${baseUrl}${RPC_PATH}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: "{}",
  });

  if (res.status !== 204) {
    const text = (await res.text()).slice(0, 500);
    console.error(`Supabase heartbeat cron failed: HTTP ${res.status}`, text);
    return NextResponse.json(
      { error: "heartbeat failed", status: res.status },
      { status: 502 },
    );
  }

  return new NextResponse(null, { status: 204 });
}