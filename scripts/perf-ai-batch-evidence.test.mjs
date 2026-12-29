import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

describe("Phase 6: AI endpoints, batch writes, evidence caching & case CRUD perf", () => {
  it("createCaseWithClaims uses single atomic nested prisma.case.create", () => {
    const src = read("src/lib/cases/create-case.ts");
    assert.match(src, /collaborators:\s*\{\s*create:/);
    assert.match(src, /claims:\s*\{\s*create:/);
    assert.doesNotMatch(src, /grantCaseCollaborator/);
    assert.doesNotMatch(src, /findUniqueOrThrow/);
  });

  it("POST /api/cases defers analytics and onboarding via after()", () => {
    const src = read("src/app/api/cases/route.ts");
    assert.match(src, /import\s*\{[^}]*\bafter\b[^}]*\}\s*from\s*"next\/server"/);
    assert.match(src, /after\(runPostCreate\)/);
  });

  it("applyFactsIntakeSuggestion and transcript analyze use batch createMany", () => {
    const helper = read("src/lib/cases/apply-facts-intake.ts");
    assert.match(helper, /tx\.fact\.createMany/);
    assert.match(helper, /tx\.timelineEntry\.createMany/);
    assert.match(helper, /tx\.witness\.createMany/);
    assert.match(helper, /tx\.damages\.createMany/);
    assert.doesNotMatch(helper, /tx\.fact\.create\(/);

    const route = read(
      "src/app/api/cases/[id]/transcripts/[transcriptId]/analyze/route.ts",
    );
    assert.match(route, /applyFactsIntakeSuggestion/);
    assert.doesNotMatch(route, /tx\.fact\.create\(/);
  });

  it("gather-evidence-for-intake caches extractedText and uses bounded concurrency", () => {
    const src = read("src/lib/evidence/gather-evidence-for-intake.ts");
    assert.match(src, /EXTRACTION_CONCURRENCY\s*=\s*4/);
    assert.match(src, /metadataCachedExtractedText/);
    assert.match(src, /extractedText/);
    assert.match(src, /scheduleMetadataCacheWrites/);
    // Supabase client should be created outside downloadEvidenceBuffer
    const fnStart = src.indexOf("async function downloadEvidenceBuffer");
    const fnEnd = src.indexOf("function metadataObject");
    assert.doesNotMatch(
      src.slice(fnStart, fnEnd),
      /createSupabaseServerClient/,
    );
  });

  it("AI routes export maxDuration and parallelize pre-AI queries with slim selects", () => {
    const routes = [
      "src/app/api/ai/case-intake/route.ts",
      "src/app/api/cases/[id]/analyze/route.ts",
      "src/app/api/cases/[id]/draft/route.ts",
      "src/app/api/cases/[id]/chat/route.ts",
      "src/app/api/cases/[id]/drafts/[draftId]/review/route.ts",
      "src/app/api/cases/[id]/ai-intake/route.ts",
      "src/app/api/cases/[id]/transcripts/[transcriptId]/analyze/route.ts",
    ];
    for (const rel of routes) {
      const src = read(rel);
      assert.match(src, /export const maxDuration = 60;/, `${rel} missing maxDuration`);
    }

    const analyze = read("src/app/api/cases/[id]/analyze/route.ts");
    assert.match(analyze, /caseTask\.createMany/);
    assert.doesNotMatch(analyze, /caseTask\.create\(/);
    assert.match(analyze, /Promise\.all\(\[/);

    const review = read("src/app/api/cases/[id]/drafts/[draftId]/review/route.ts");
    assert.match(review, /Promise\.all\(\[/);
    assert.doesNotMatch(review, /prisma\.case\.findFirst/);
  });

  it("AI prompts use compact JSON serialization (no pretty-printed null, 2)", () => {
    const files = [
      "src/lib/ai/prompts.ts",
      "src/lib/ai/draft-document-prompts.ts",
      "src/lib/ai/draft-review-prompts.ts",
      "src/lib/ai/adaptive-intake-prompts.ts",
    ];
    for (const rel of files) {
      const src = read(rel);
      assert.doesNotMatch(
        src,
        /JSON\.stringify\([^)]*,\s*null,\s*2\)/,
        `${rel} still pretty-prints JSON`,
      );
    }
  });

  it("build-transcript-context caps per-transcript and total prompt chars", () => {
    const src = read("src/lib/transcripts/build-transcript-context.ts");
    assert.match(src, /PER_TRANSCRIPT_CHAR_LIMIT/);
    assert.match(src, /TOTAL_TRANSCRIPT_CHAR_LIMIT/);
  });

  it("transcript import lazy-imports transcribe-audio and parallelizes upload + transcription", () => {
    const src = read("src/app/api/cases/[id]/transcripts/import/route.ts");
    assert.doesNotMatch(
      src,
      /^import\s+[\s\S]*from\s+"@\/lib\/transcripts\/transcribe-audio"/m,
    );
    assert.match(src, /import\("@\/lib\/transcripts\/transcribe-audio"\)/);
    assert.match(src, /Promise\.all\(\[uploadPromise,\s*transcribePromise\]\)/);
  });

  it("case CRUD routes eliminate duplicate queries and defer emails via after()", () => {
    const deleteRoute = read("src/app/api/cases/[id]/route.ts");
    assert.match(deleteRoute, /preloadedEvidenceUrls/);

    const evidenceRoute = read("src/app/api/cases/[id]/evidence/route.ts");
    assert.match(evidenceRoute, /skipCaseCheck:\s*true/);

    const commentsRoute = read(
      "src/app/api/cases/[id]/drafts/[draftId]/comments/route.ts",
    );
    assert.match(commentsRoute, /after\(sendMentions\)/);

    const tasksRoute = read("src/app/api/cases/[id]/tasks/route.ts");
    assert.match(tasksRoute, /after\(sendMail\)/);

    const taskDetailRoute = read("src/app/api/cases/[id]/tasks/[taskId]/route.ts");
    assert.match(taskDetailRoute, /after\(sendMail\)/);
    assert.match(taskDetailRoute, /caseTask\.deleteMany/);

    const deleteHelper = read("src/lib/cases/delete-case.ts");
    assert.match(deleteHelper, /case\.deleteMany\(\{\s*where:\s*\{\s*id:\s*caseId,\s*organizationId\s*\}/);

    const analyzeRoute = read("src/app/api/cases/[id]/analyze/route.ts");
    assert.match(analyzeRoute, /prisma\.\$transaction/);

    const factsApply = read("src/lib/cases/apply-facts-intake.ts");
    assert.doesNotMatch(factsApply, /Promise\.all/);

    const gather = read("src/lib/evidence/gather-evidence-for-intake.ts");
    assert.match(gather, /extractedText\.length > 0/);

    const newCasePage = read("src/app/(workspace)/dashboard/cases/new/page.tsx");
    assert.match(newCasePage, /useMemo/);
    assert.match(newCasePage, /selectedClaimTypes\.has/);
    assert.doesNotMatch(newCasePage, /router\.refresh\(\)/);
  });
});
