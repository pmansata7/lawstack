import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("Phase 7: Public client intake, inbox, voice TTS & Twilio perf", () => {
  it("listClientIntakeInboxLinks uses slim select and avoids N+1 voicePin writes", () => {
    const src = read("src/lib/client-intake/inbox-links.ts");
    assert.match(src, /select:\s*\{/);
    assert.doesNotMatch(src, /ensureClientIntakeVoicePin/);
    assert.doesNotMatch(src, /include:\s*\{/);
  });

  it("validate-link exports slim getClientIntakeLinkMetaByToken used by voice, upload, and firm session paths", () => {
    const validate = read("src/lib/client-intake/validate-link.ts");
    assert.match(validate, /export async function getClientIntakeLinkMetaByToken/);

    const slimCallers = [
      "src/lib/client-intake/firm-intake-session.ts",
      "src/lib/client-intake/upload-evidence.ts",
      "src/app/api/public/intake/[token]/voice/tts/route.ts",
      "src/app/api/public/intake/[token]/voice/tts/stream/route.ts",
      "src/app/api/public/intake/[token]/voice/transcribe/route.ts",
    ];
    for (const rel of slimCallers) {
      const src = read(rel);
      assert.match(
        src,
        /getClientIntakeLinkMetaByToken/,
        `${rel} should use slim getClientIntakeLinkMetaByToken`,
      );
      if (rel === "src/lib/client-intake/upload-evidence.ts") {
        assert.match(
          src,
          /ensureClientIntakeUploadMatter/,
          "upload path may load full link only when provisioning an upload matter",
        );
        continue;
      }
      assert.doesNotMatch(
        src,
        /getClientIntakeLinkByToken/,
        `${rel} should not pull full ClientIntakeLink JSON blobs`,
      );
    }
  });

  it("createClientIntakeLink and ensureClientIntakeVoicePin use optimistic insert/update with P2002 retry", () => {
    const createLink = read("src/lib/client-intake/create-link.ts");
    assert.match(createLink, /generateCandidateVoicePin/);
    assert.match(createLink, /P2002/);
    assert.doesNotMatch(createLink, /allocateClientIntakeVoicePin/);

    const ensurePin = read("src/lib/client-intake/ensure-voice-pin.ts");
    assert.match(ensurePin, /generateCandidateVoicePin/);
    assert.match(ensurePin, /P2002/);
    assert.doesNotMatch(ensurePin, /allocateClientIntakeVoicePin/);
  });

  it("intake-tts and transcribe-audio use Cartesia only with no OpenAI TTS/Whisper fallback", () => {
    const tts = read("src/lib/voice/intake-tts.ts");
    const stt = read("src/lib/transcripts/transcribe-audio.ts");
    assert.match(tts, /synthesizeCartesiaSpeechMp3/);
    assert.doesNotMatch(tts, /openai-tts|OPENAI_API_KEY/);
    assert.match(stt, /transcribeCartesiaAudioBuffer/);
    assert.doesNotMatch(stt, /whisper-1|OPENAI_API_KEY|from "openai"/);
  });

  it("service.ts eliminates findUniqueOrThrow re-read and parallelizes getPublicIntakeMeta", () => {
    const src = read("src/lib/client-intake/service.ts");
    assert.doesNotMatch(src, /clientIntakeLink\.findUniqueOrThrow/);
    const metaIdx = src.indexOf("export async function getPublicIntakeMeta");
    const metaBody = src.slice(metaIdx);
    assert.match(metaBody, /Promise\.all\(\[/);
    assert.match(metaBody, /prisma\.organization\.findUnique/);
    assert.match(metaBody, /prisma\.intakeSession\.findUnique/);
  });

  it("complete.ts and public-turn.ts parallelize DB writes and defer emails/analytics via after()", () => {
    const complete = read("src/lib/client-intake/complete.ts");
    assert.match(complete, /import\s*\{[^}]*\bafter\b[^}]*\}\s*from\s*"next\/server"/);
    assert.match(complete, /scheduleAttorneyIntakeCompleted/);
    assert.match(complete, /Promise\.all\(\[/);

    const turn = read("src/lib/client-intake/public-turn.ts");
    assert.match(turn, /import\s*\{[^}]*\bafter\b[^}]*\}\s*from\s*"next\/server"/);
    assert.match(turn, /after\(logEvents\)/);
  });

  it("twilio-intake drops redundant clientIntakeLink include and skips getPublicIntakeMeta on speech turns", () => {
    const src = read("src/lib/client-intake/twilio-intake.ts");
    assert.doesNotMatch(src, /include:\s*\{\s*clientIntakeLink:\s*true\s*\}/);
    const speechIdx = src.indexOf('if (input.phase === "speech")');
    const afterSpeechIdx = src.indexOf("const [session, meta] = await Promise.all");
    assert.ok(speechIdx > 0 && afterSpeechIdx > speechIdx);
    assert.doesNotMatch(
      src.slice(speechIdx, afterSpeechIdx),
      /getPublicIntakeMeta/,
    );
  });

  it("public evidence upload uses bounded concurrency (3) and defers lastAccessedAt via after()", () => {
    const ui = read("src/components/client-intake/public-intake-evidence-upload.tsx");
    assert.match(ui, /UPLOAD_CONCURRENCY\s*=\s*3/);

    const server = read("src/lib/client-intake/upload-evidence.ts");
    assert.match(server, /after\(touchLastAccessed\)/);
  });
});
