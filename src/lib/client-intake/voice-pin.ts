import { randomInt } from "crypto";
import { prisma } from "@/lib/prisma";

/** Six-digit DTMF-friendly pin; unique across intake links. */
export async function allocateClientIntakeVoicePin(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const pin = String(randomInt(100_000, 1_000_000));
    const existing = await prisma.clientIntakeLink.findUnique({
      where: { voicePin: pin },
      select: { id: true },
    });
    if (!existing) return pin;
  }
  throw new Error("Could not allocate voice intake pin");
}

export async function getClientIntakeLinkByVoicePin(pin: string) {
  const normalized = pin.replace(/\D/g, "");
  if (normalized.length !== 6) return null;
  return prisma.clientIntakeLink.findUnique({
    where: { voicePin: normalized },
  });
}