import "server-only";

import type { ClientIntakeLink } from "@prisma/client";
import twilio from "twilio";
import { prisma } from "@/lib/prisma";
import { getPublicIntakeMeta } from "@/lib/client-intake/service";
import { executePublicIntakeTurn } from "@/lib/client-intake/public-turn";
import { clampForSpeech } from "@/lib/client-intake/assistant-message";
import {
  formatQuestionForSpeech,
  intakeCompleteSpeech,
  intakeErrorSpeech,
  intakeNoSpeechHeard,
  intakeOpeningSpeech,
  intakePinPromptSpeech,
  resolveIntakeCompleteSpeechForTwilio,
  resolveIntakeTurnSpeechForTwilio,
} from "@/lib/client-intake/voice-speech";
import {
  getTwilioWebhookBaseUrl,
  isTwilioVoiceConfigured,
} from "@/lib/client-intake/voice-config";
import { getClientIntakeLinkByVoicePin } from "@/lib/client-intake/voice-pin";
import {
  clientIntakeLinkError,
  getClientIntakeLinkByToken,
} from "@/lib/client-intake/validate-link";
import { ensureClientIntakeVoicePin } from "@/lib/client-intake/ensure-voice-pin";

type VoiceSessionState = {
  currentQuestionId?: string | null;
  awaitingPin?: boolean;
};

function gatherUrl(token: string | null, phase: "speech" | "pin"): string | null {
  const base = getTwilioWebhookBaseUrl();
  if (!base) return null;
  const qs = new URLSearchParams({ phase });
  if (token) qs.set("token", token);
  return `${base}/api/twilio/voice/intake?${qs.toString()}`;
}

function redirectUrl(token: string): string | null {
  const base = getTwilioWebhookBaseUrl();
  if (!base) return null;
  return `${base}/api/twilio/voice/intake?token=${encodeURIComponent(token)}`;
}

function twimlXml(response: twilio.twiml.VoiceResponse): string {
  return response.toString();
}

async function getOrCreateSession(linkId: string, callSid: string) {
  return prisma.clientIntakeVoiceSession.upsert({
    where: { twilioCallSid: callSid },
    create: { clientIntakeLinkId: linkId, twilioCallSid: callSid, state: {} },
    update: {},
    select: { id: true, state: true },
  });
}

async function resolveLinkFromToken(token: string | null): Promise<ClientIntakeLink | null> {
  if (!token?.trim()) return null;
  const link = await getClientIntakeLinkByToken(token.trim());
  if (!link) return null;
  const err = clientIntakeLinkError(link);
  if (err === "not_found" || err === "revoked" || err === "expired") return null;
  return ensureClientIntakeVoicePin(link);
}

function appendGoodbyeForHangup(spoken: string): string {
  return /\bgoodbye[.!]?\s*$/i.test(spoken) ? spoken : `${spoken} Goodbye.`;
}

export async function handleTwilioIntakeWebhook(input: {
  token: string | null;
  phase: "start" | "speech" | "pin";
  callSid: string;
  speechResult?: string | null;
  digits?: string | null;
}): Promise<string> {
  const response = new twilio.twiml.VoiceResponse();

  if (input.phase === "pin" || (!input.token?.trim() && input.phase === "start")) {
    if (input.digits) {
      const raw = input.digits.replace(/\D/g, "").slice(0, 6);
      const link = await getClientIntakeLinkByVoicePin(raw);
      const err = link ? clientIntakeLinkError(link) : "not_found";
      if (!link || err === "not_found" || err === "revoked" || err === "expired") {
        response.say(intakeErrorSpeech("That code was not recognized."));
        response.redirect({ method: "POST" }, gatherUrl(null, "pin") ?? "");
        return twimlXml(response);
      }
      const target = redirectUrl(link.token);
      if (target) {
        response.redirect({ method: "POST" }, target);
      } else {
        response.say("Phone intake is not configured. Goodbye.");
        response.hangup();
      }
      return twimlXml(response);
    }

    const pinUrl = gatherUrl(null, "pin");
    if (!pinUrl) {
      response.say("Phone intake is not available. Goodbye.");
      response.hangup();
      return twimlXml(response);
    }
    response.say(intakePinPromptSpeech());
    const gather = response.gather({
      input: ["dtmf"],
      finishOnKey: "#",
      timeout: 12,
      numDigits: 6,
      action: pinUrl,
      method: "POST",
    });
    gather.say("Enter your six digit code now.");
    response.redirect({ method: "POST" }, pinUrl);
    return twimlXml(response);
  }

  const link = await resolveLinkFromToken(input.token);
  if (!link) {
    response.say("This intake link is not available. Goodbye.");
    response.hangup();
    return twimlXml(response);
  }

  const completedErr = clientIntakeLinkError(link);
  if (completedErr === "completed") {
    response.say(intakeCompleteSpeech());
    response.hangup();
    return twimlXml(response);
  }

  const speechUrl = gatherUrl(link.token, "speech");
  if (!speechUrl || !isTwilioVoiceConfigured()) {
    response.say("Phone intake is not configured. Goodbye.");
    response.hangup();
    return twimlXml(response);
  }

  if (input.phase === "speech") {
    const utterance = input.speechResult?.trim();
    if (!utterance) {
      response.say(intakeNoSpeechHeard());
      response.redirect({ method: "POST" }, speechUrl);
      return twimlXml(response);
    }

    const session = await getOrCreateSession(link.id, input.callSid);
    const state = (session.state ?? {}) as VoiceSessionState;
    const pending =
      (link.intakePendingQuestions as Array<{ id: string; prompt: string }> | null) ??
      [];
    let turnResult;
    if (pending.length === 0) {
      turnResult = await executePublicIntakeTurn(link, { narrative: utterance });
    } else {
      const questionId =
        state.currentQuestionId ?? pending[0]?.id ?? null;
      if (!questionId) {
        turnResult = await executePublicIntakeTurn(link, { narrative: utterance });
      } else {
        turnResult = await executePublicIntakeTurn(link, {
          answer: { questionId, answer: utterance },
        });
      }
    }

    if (!turnResult.ok) {
      response.say(intakeErrorSpeech(turnResult.error));
      response.redirect({ method: "POST" }, speechUrl);
      return twimlXml(response);
    }

    if (turnResult.complete) {
      const spoken = turnResult.spokenMessage?.trim();
      response.say(
        spoken
          ? clampForSpeech(appendGoodbyeForHangup(spoken), 1500)
          : resolveIntakeCompleteSpeechForTwilio(turnResult.assistantMessage),
      );
      response.hangup();
      return twimlXml(response);
    }

    const next = turnResult.nextQuestions[0];
    const nextState: VoiceSessionState = {
      currentQuestionId: next?.id ?? null,
    };
    await prisma.clientIntakeVoiceSession.update({
      where: { id: session.id },
      data: { state: nextState as object },
      select: { id: true },
    });

    const prompt = clampForSpeech(
      turnResult.spokenMessage?.trim() ||
        resolveIntakeTurnSpeechForTwilio({
          assistantMessage: turnResult.assistantMessage,
          nextQuestion: next ?? null,
          openingFallback: intakeOpeningSpeech("your law firm", false),
        }),
      1500,
    );

    response.say(prompt);
    const gather = response.gather({
      input: ["speech"],
      speechTimeout: "auto",
      timeout: 3,
      action: speechUrl,
      method: "POST",
    });
    gather.say("Please speak after the tone.");
    response.redirect({ method: "POST" }, speechUrl);
    return twimlXml(response);
  }

  const [session, meta] = await Promise.all([
    getOrCreateSession(link.id, input.callSid),
    getPublicIntakeMeta(link),
  ]);
  const pending = meta.pendingQuestions ?? [];
  const opening = intakeOpeningSpeech(meta.firmName, pending.length > 0);
  const firstQuestion =
    pending.length > 0 ? formatQuestionForSpeech(pending[0]) : opening;

  await prisma.clientIntakeVoiceSession.update({
    where: { id: session.id },
    data: {
      state: {
        currentQuestionId: pending[0]?.id ?? null,
      } satisfies VoiceSessionState as object,
    },
    select: { id: true },
  });

  response.say(firstQuestion);
  const gather = response.gather({
    input: ["speech"],
    speechTimeout: "auto",
    timeout: 3,
    action: speechUrl,
    method: "POST",
  });
  gather.say("Please speak after the tone.");
  response.redirect({ method: "POST" }, speechUrl);
  return twimlXml(response);
}