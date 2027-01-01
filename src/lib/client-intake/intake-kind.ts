/**
 * Kinds of intake participants a law firm can send a link to.
 * Pure helpers with zero DB/SDK dependencies so they can be shared by
 * client components, server routes, and node:test unit tests.
 */

export const CLIENT_INTAKE_KINDS = [
  "CLIENT",
  "CO_CLIENT",
  "WITNESS",
  "OPPOSING_PARTY",
  "EXPERT",
  "OTHER",
] as const;

export type ClientIntakeKindValue = (typeof CLIENT_INTAKE_KINDS)[number];

export function isClientIntakeKind(value: unknown): value is ClientIntakeKindValue {
  return (
    typeof value === "string" &&
    (CLIENT_INTAKE_KINDS as readonly string[]).includes(value)
  );
}

export const intakeKindLabel: Record<ClientIntakeKindValue, string> = {
  CLIENT: "Client",
  CO_CLIENT: "Co-client",
  WITNESS: "Witness",
  OPPOSING_PARTY: "Opposing party",
  EXPERT: "Expert witness",
  OTHER: "Other",
};

export const intakeKindContactLabel: Record<ClientIntakeKindValue, string> = {
  CLIENT: "Client contact details",
  CO_CLIENT: "Co-client contact details",
  WITNESS: "Witness contact details",
  OPPOSING_PARTY: "Opposing party contact details",
  EXPERT: "Expert witness contact details",
  OTHER: "Intake contact details",
};

/** Whether an intake kind describes a witness (fact or expert) of the case. */
export function isWitnessIntakeKind(kind: ClientIntakeKindValue): boolean {
  return kind === "WITNESS" || kind === "EXPERT";
}

/** Whether an intake kind describes the client's own party (primary or co-client). */
export function isClientPartyIntakeKind(kind: ClientIntakeKindValue): boolean {
  return kind === "CLIENT" || kind === "CO_CLIENT";
}

/**
 * Non-client intake kinds run their own per-link conversation so multiple people
 * can complete intake for the same matter without sharing one conversation thread.
 */
export function usesStandaloneConversation(kind: ClientIntakeKindValue): boolean {
  return kind !== "CLIENT";
}

export function intakeKindPromptGuidance(kind: ClientIntakeKindValue): string {
  switch (kind) {
    case "CLIENT":
      return "";
    case "CO_CLIENT":
      return "\n\nIntake participant: You are speaking with a co-client on this matter. Focus on facts they personally know and any details that differ from the primary client's account; do not assume they are the sole plaintiff/defendant.";
    case "WITNESS":
      return "\n\nIntake participant: You are speaking with a witness (not the client) about this matter. Focus on what they personally saw, heard, or know, when and where it happened, and how the legal team can reach them. Do not ask them to describe the client's damages or legal claims.";
    case "EXPERT":
      return "\n\nIntake participant: You are speaking with an expert witness about this matter. Focus on their qualifications, the opinions they can offer, the facts or materials they need to review, and how the legal team can reach them.";
    case "OPPOSING_PARTY":
      return "\n\nIntake participant: You are speaking with the opposing party (not your client) about this matter. Gather their account and contact details neutrally, without giving legal advice or revealing the client's strategy.";
    case "OTHER":
      return "\n\nIntake participant: You are speaking with an additional intake participant about this matter (not necessarily the client). Focus on the information they can provide and how the legal team can reach them.";
  }
}
