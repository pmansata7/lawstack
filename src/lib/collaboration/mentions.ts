const MENTION_EMAIL_REGEX = /@([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;

/** Extract normalized @email mentions from free-form comment text. */
export function extractMentionEmails(content: string): string[] {
  if (!content.trim()) return [];
  const found = new Set<string>();
  for (const match of content.matchAll(MENTION_EMAIL_REGEX)) {
    const email = match[1]?.trim().toLowerCase();
    if (email) found.add(email);
  }
  return [...found];
}