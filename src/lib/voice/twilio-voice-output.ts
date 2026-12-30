import type twilio from "twilio";
import { buildTwilioVoicePlaybackUrl } from "@/lib/voice/twilio-playback-url";

type TwilioSayTarget = twilio.twiml.VoiceResponse | ReturnType<twilio.twiml.VoiceResponse["gather"]>;

/** Platform TTS MP3 via `<Play>` when `usePlayback`; otherwise Twilio Polly `<Say>`. */
export async function twilioSpeak(
  target: TwilioSayTarget,
  text: string,
  usePlayback: boolean,
): Promise<void> {
  const playUrl = usePlayback ? await buildTwilioVoicePlaybackUrl(text) : null;
  if (playUrl) {
    target.play(playUrl);
    return;
  }
  target.say(text);
}