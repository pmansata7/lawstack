/** Returns chronological order after fetching newest-first from the database. */
export function chronologicalTimelineWindow<T>(
  newestFirst: T[],
): T[] {
  return [...newestFirst].reverse();
}