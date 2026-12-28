/** Safety cap for unbounded matter lists (directory, API). */
export const MAX_ORG_CASES_LIST = 500;

/** Initial SSR payload for /dashboard/cases (full org count still shown separately). */
export const MATTERS_DIRECTORY_CASES_LIMIT = 100;

/** Recent matters on the workspace home (UI shows at most 6 cards). */
export const DASHBOARD_HOME_CASES_LIMIT = 12;

/** Resolve `take` for GET /api/cases from optional `limit` query param. */
export function parseCasesListTake(limitRaw: string | null): number {
  const limitParam = Number(limitRaw ?? "");
  if (Number.isFinite(limitParam) && limitParam > 0) {
    return Math.min(Math.floor(limitParam), MAX_ORG_CASES_LIST);
  }
  return MATTERS_DIRECTORY_CASES_LIMIT;
}