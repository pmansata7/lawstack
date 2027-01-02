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
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import { resolveIntakeTtsProvider } from "@/lib/voice/platform-voice-config";
import { canSignTwilioVoicePlaybackUrls } from "@/lib/voice/twilio-playback-url";
import { twilioSpeak } from "@/lib/voice/twilio-voice-output";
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

async function gatherUrl(
  token: string | null,
  phase: "speech" | "pin",
): Promise<string | null> {
  const base = await getTwilioWebhookBaseUrl();
  if (!base) return null;
  const qs = new URLSearchParams({ phase });
  if (token) qs.set("token", token);
  return `${base}/api/twilio/voice/intake?${qs.toString()}`;
}

async function redirectUrl(token: string): Promise<string | null> {
  const base = await getTwilioWebhookBaseUrl();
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

async function resolvePlatformTtsPlayback(): Promise<boolean> {
  if (!(await canSignTwilioVoicePlaybackUrls())) return false;
  const env = await getEffectivePlatformEnv();
  return resolveIntakeTtsProvider(env) !== null;
}

async function addSpeechGather(
  response: twilio.twiml.VoiceResponse,
  speechUrl: string,
  prompt: string,
  usePlayback: boolean,
): Promise<void> {
  const gather = response.gather({
    input: ["speech"],
    speechTimeout: "auto",
    timeout: 6,
    bargeIn: true,
    action: speechUrl,
    method: "POST",
  });
  await twilioSpeak(gather, prompt, usePlayback);
  response.redirect({ method: "POST" }, speechUrl);
}

export async function handleTwilioIntakeWebhook(input: {
  token: string | null;
  phase: "start" | "speech" | "pin";
  callSid: string;
  speechResult?: string | null;
  digits?: string | null;
}): Promise<string> {
  const response = new twilio.twiml.VoiceResponse();
  const usePlayback = await resolvePlatformTtsPlayback();

  if (input.phase === "pin" || (!input.token?.trim() && input.phase === "start")) {
    if (input.digits) {
      const raw = input.digits.replace(/\D/g, "").slice(0, 6);
      const link = await getClientIntakeLinkByVoicePin(raw);
      const err = link ? clientIntakeLinkError(link) : "not_found";
      if (!link || err === "not_found" || err === "revoked" || err === "expired") {
        const pinUrl = await gatherUrl(null, "pin");
        if (!pinUrl) {
          await twilioSpeak(response, "Phone intake is not available. Goodbye.", usePlayback);
          response.hangup();
          return twimlXml(response);
        }
        const retryGather = response.gather({
          input: ["dtmf"],
          finishOnKey: "#",
          timeout: 12,
          numDigits: 6,
          action: pinUrl,
          method: "POST",
        });
        await twilioSpeak(
          retryGather,
          `${intakeErrorSpeech("That code was not recognized.")} Enter your six digit code now.`,
          usePlayback,
        );
        response.redirect({ method: "POST" }, pinUrl);
        return twimlXml(response);
      }
      const target = await redirectUrl(link.token);
      if (target) {
        response.redirect({ method: "POST" }, target);
      } else {
        await twilioSpeak(response, "Phone intake is not configured. Goodbye.", usePlayback);
        response.hangup();
      }
      return twimlXml(response);
    }

    const pinUrl = await gatherUrl(null, "pin");
    if (!pinUrl) {
      await twilioSpeak(response, "Phone intake is not available. Goodbye.", usePlayback);
      response.hangup();
      return twimlXml(response);
    }
    const gather = response.gather({
      input: ["dtmf"],
      finishOnKey: "#",
      timeout: 12,
      numDigits: 6,
      action: pinUrl,
      method: "POST",
    });
    await twilioSpeak(gather, intakePinPromptSpeech(), usePlayback);
    response.redirect({ method: "POST" }, pinUrl);
    return twimlXml(response);
  }

  const link = await resolveLinkFromToken(input.token);
  if (!link) {
    await twilioSpeak(response, "This intake link is not available. Goodbye.", usePlayback);
    response.hangup();
    return twimlXml(response);
  }

  const completedErr = clientIntakeLinkError(link);
  if (completedErr === "completed") {
    await twilioSpeak(response, intakeCompleteSpeech(), usePlayback);
    response.hangup();
    return twimlXml(response);
  }

  const speechUrl = await gatherUrl(link.token, "speech");
  const twilioReady = await isTwilioVoiceConfigured();
  if (!speechUrl || !twilioReady) {
    await twilioSpeak(response, "Phone intake is not configured. Goodbye.", usePlayback);
    response.hangup();
    return twimlXml(response);
  }

  if (input.phase === "speech") {
    const utterance = input.speechResult?.trim();
    if (!utterance) {
      await addSpeechGather(response, speechUrl, intakeNoSpeechHeard(), usePlayback);
      return twimlXml(response);
    }

    const session = await getOrCreateSession(link.id, input.callSid);
    const state = (session.state ?? {}) as VoiceSessionState;
    const pending =
      (link.intakePendingQuestions as Array<{ id: string; prompt: string }> | null) ??
      [];
    const questionId = state.currentQuestionId ?? pending[0]?.id ?? null;
    const turnResult = questionId
      ? await executePublicIntakeTurn(link, {
          answer: { questionId, answer: utterance },
          fromVoice: true,
        })
      : await executePublicIntakeTurn(link, {
          narrative: utterance,
          fromVoice: true,
        });

    if (!turnResult.ok) {
      await addSpeechGather(
        response,
        speechUrl,
        intakeErrorSpeech(turnResult.error),
        usePlayback,
      );
      return twimlXml(response);
    }

    if (turnResult.complete) {
      const spoken = turnResult.spokenMessage?.trim();
      await twilioSpeak(
        response,
        spoken
          ? clampForSpeech(appendGoodbyeForHangup(spoken), 1500)
          : resolveIntakeCompleteSpeechForTwilio(turnResult.assistantMessage),
        usePlayback,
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

    await addSpeechGather(response, speechUrl, prompt, usePlayback);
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

  await addSpeechGather(response, speechUrl, firstQuestion, usePlayback);
  return twimlXml(response);
}