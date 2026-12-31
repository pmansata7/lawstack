"use client";

import {
  INTAKE_ACCESS_HEADER,
  INTAKE_ACCESS_REQUIRED_EVENT,
  INTAKE_ACCESS_TICKET_HEADER,
  intakeAccessStorageKey,
} from "@/lib/client-intake/intake-access-contract";

/**
 * The access ticket lives in sessionStorage so it disappears when the tab is closed;
 * a refresh keeps it. If the browser blocks storage, an in-memory fallback keeps the
 * page working for as long as it stays open.
 */
const memoryTickets = new Map<string, string>();

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readIntakeAccessToken(token: string): string | null {
  try {
    return (
      memoryTickets.get(token) || storage()?.getItem(intakeAccessStorageKey(token)) || null
    );
  } catch {
    return memoryTickets.get(token) || null;
  }
}

export function storeIntakeAccessToken(token: string, ticket: string | null | undefined) {
  if (!ticket) return;
  memoryTickets.set(token, ticket);
  try {
    storage()?.setItem(intakeAccessStorageKey(token), ticket);
  } catch {
    // Memory fallback already holds the ticket.
  }
}

export function clearIntakeAccessToken(token: string) {
  memoryTickets.delete(token);
  try {
    storage()?.removeItem(intakeAccessStorageKey(token));
  } catch {
    // Nothing else to clear.
  }
}

function notifyIntakeAccessRequired(token: string) {
  window.dispatchEvent(new CustomEvent(INTAKE_ACCESS_REQUIRED_EVENT, { detail: { token } }));
}

/** Subscribe to "this intake now needs the emailed code"; returns an unsubscribe function. */
export function onIntakeAccessRequired(
  token: string,
  listener: () => void,
): () => void {
  const handler = (event: Event) => {
    if ((event as CustomEvent<{ token?: string }>).detail?.token === token) listener();
  };
  window.addEventListener(INTAKE_ACCESS_REQUIRED_EVENT, handler);
  return () => window.removeEventListener(INTAKE_ACCESS_REQUIRED_EVENT, handler);
}

/**
 * `fetch` for `/api/public/intake/...` requests. Sends the tab's access ticket and
 * stores any ticket the server hands back when an open intake becomes locked.
 * A 401 means the intake is locked and this tab has no valid ticket.
 */
export async function intakeAccessFetch(
  token: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  const ticket = readIntakeAccessToken(token);
  if (ticket) headers.set(INTAKE_ACCESS_HEADER, ticket);

  const res = await fetch(path, { ...init, headers });
  if (res.status === 401) {
    clearIntakeAccessToken(token);
    notifyIntakeAccessRequired(token);
  } else {
    storeIntakeAccessToken(token, res.headers.get(INTAKE_ACCESS_TICKET_HEADER));
  }
  return res;
}

export interface IntakeAccessStartResult {
  /** The tab was given a ticket and can open the intake directly. */
  accessToken: string | null;
  /** The intake is locked and needs the emailed one-time code. */
  locked: boolean;
  emailMasked: string | null;
}

/**
 * Reports that the intake page is open in this tab. The first open of an intake
 * starts it and receives a ticket; afterwards the intake asks for the emailed code.
 */
export async function startIntakeAccess(token: string): Promise<IntakeAccessStartResult> {
  if (readIntakeAccessToken(token)) {
    return { accessToken: readIntakeAccessToken(token), locked: false, emailMasked: null };
  }
  const res = await intakeAccessFetch(token, `/api/public/intake/${token}/access`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as {
    accessToken?: unknown;
    locked?: unknown;
    emailMasked?: unknown;
  } | null;
  if (!res.ok || !data) {
    return { accessToken: null, locked: true, emailMasked: null };
  }
  const accessToken = typeof data.accessToken === "string" ? data.accessToken : null;
  if (accessToken) storeIntakeAccessToken(token, accessToken);
  return {
    accessToken,
    locked: Boolean(data.locked) && !accessToken,
    emailMasked: typeof data.emailMasked === "string" ? data.emailMasked : null,
  };
}
