import type twilio from "twilio";
import { buildTwilioVoicePlaybackUrl } from "@/lib/voice/twilio-playback-url";

type TwilioSayTarget = twilio.twiml.VoiceResponse | ReturnType<twilio.twiml.VoiceResponse["gather"]>;

/** Platform TTS MP3 via `<Play>` when `usePlayback`; otherwise Twilio Polly `<Say>`. */
export function twilioSpeak(
  target: TwilioSayTarget,
  text: string,
  usePlayback: boolean,
): void {
  const playUrl = usePlayback ? buildTwilioVoicePlaybackUrl(text) : null;
  if (playUrl) {
    target.play(playUrl);
    return;
  }
  target.say(text);
}