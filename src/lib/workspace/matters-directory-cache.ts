import type { WorkspaceCaseSummary } from "./product-guide";

export type MattersDirectoryPayload = {
  cases: WorkspaceCaseSummary[];
  totalCaseCount: number;
  truncated: boolean;
  loadError: string | null;
};

export const MATTERS_DIRECTORY_CACHE_TTL_MS = 30_000;

let cachedMatters: {
  orgName: string;
  payload: MattersDirectoryPayload;
  expiresAt: number;
} | null = null;

type MattersInvalidationListener = (event: { deletedCaseId?: string }) => void;

const mattersInvalidationListeners = new Set<MattersInvalidationListener>();

export function invalidateMattersDirectoryCache(options?: {
  deletedCaseId?: string;
  notify?: boolean;
}): void {
  cachedMatters = null;
  if (options?.notify === false) return;
  for (const listener of mattersInvalidationListeners) {
    listener({ deletedCaseId: options?.deletedCaseId });
  }
}

export function readCachedMattersDirectory(
  orgName: string,
): MattersDirectoryPayload | null {
  if (!cachedMatters || cachedMatters.orgName !== orgName) return null;
  if (cachedMatters.expiresAt <= Date.now()) {
    cachedMatters = null;
    return null;
  }
  return cachedMatters.payload;
}

export function writeCachedMattersDirectory(
  orgName: string,
  payload: MattersDirectoryPayload,
): void {
  if (payload.loadError) return;
  cachedMatters = {
    orgName,
    payload,
    expiresAt: Date.now() + MATTERS_DIRECTORY_CACHE_TTL_MS,
  };
}

export function subscribeMattersDirectoryInvalidation(
  listener: MattersInvalidationListener,
): () => void {
  mattersInvalidationListeners.add(listener);
  return () => {
    mattersInvalidationListeners.delete(listener);
  };
}