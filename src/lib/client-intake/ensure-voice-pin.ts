import type { ClientIntakeLink } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { allocateClientIntakeVoicePin } from "@/lib/client-intake/voice-pin";

export async function ensureClientIntakeVoicePin(
  link: ClientIntakeLink,
): Promise<ClientIntakeLink> {
  if (link.voicePin) return link;
  const voicePin = await allocateClientIntakeVoicePin();
  return prisma.clientIntakeLink.update({
    where: { id: link.id },
    data: { voicePin },
  });
}