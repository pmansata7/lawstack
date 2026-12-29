import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateCandidateVoicePin } from "@/lib/client-intake/voice-pin";

function isVoicePinUniqueCollision(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.some((field) => String(field).includes("voice_pin") || String(field).includes("voicePin"));
  }
  return typeof target === "string"
    ? target.includes("voice_pin") || target.includes("voicePin")
    : true;
}

export async function ensureClientIntakeVoicePin<
  T extends { id: string; voicePin: string | null },
>(link: T): Promise<T & { voicePin: string }> {
  if (link.voicePin) {
    return link as T & { voicePin: string };
  }

  for (let attempt = 0; attempt < 12; attempt++) {
    const voicePin = generateCandidateVoicePin();
    try {
      await prisma.clientIntakeLink.update({
        where: { id: link.id },
        data: { voicePin },
        select: { id: true },
      });
      return { ...link, voicePin };
    } catch (error) {
      if (isVoicePinUniqueCollision(error)) continue;
      throw error;
    }
  }

  throw new Error("Could not allocate voice intake pin");
}