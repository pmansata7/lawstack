"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FactsTab } from "@/components/cases/facts-tab";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
const NarrativeIntakeCard = dynamic(
  () =>
    import("@/components/ai/narrative-intake-card").then((mod) => ({
      default: mod.NarrativeIntakeCard,
    })),
  { loading: () => null },
);
const TranscriptsPanel = dynamic(
  () =>
    import("@/components/cases/transcripts-panel").then((mod) => ({
      default: mod.TranscriptsPanel,
    })),
  { loading: () => null },
);
const TimelineTab = dynamic(
  () =>
    import("@/components/cases/timeline-tab").then((mod) => ({
      default: mod.TimelineTab,
    })),
  { loading: () => null },
);
const DocumentsTab = dynamic(
  () =>
    import("@/components/cases/documents-tab").then((mod) => ({
      default: mod.DocumentsTab,
    })),
  { loading: () => null },
);
const WitnessesTab = dynamic(
  () =>
    import("@/components/cases/witnesses-tab").then((mod) => ({
      default: mod.WitnessesTab,
    })),
  { loading: () => null },
);
const DamagesTab = dynamic(
  () =>
    import("@/components/cases/damages-tab").then((mod) => ({
      default: mod.DamagesTab,
    })),
  { loading: () => null },
);
const LegalElementsTab = dynamic(
  () =>
    import("@/components/cases/legal-elements-tab").then((mod) => ({
      default: mod.LegalElementsTab,
    })),
  { loading: () => null },
);
const EvidenceUploadZone = dynamic(
  () =>
    import("@/components/cases/evidence-upload-zone").then((mod) => ({
      default: mod.EvidenceUploadZone,
    })),
  { loading: () => null },
);
import { FactsIntakeReviewDialog } from "@/components/cases/facts-intake-review-dialog";
import { FACTS_INTAKE_SAMPLE_PROMPTS } from "@/lib/ai/facts-intake-sample-prompts";
import type { FactsIntakeSuggestion } from "@/lib/ai/intake-schemas";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

interface FactsTabsProps {
  caseId: string;
  tabCounts?: {
    timeline: number;
    witnesses: number;
    damages: number;
  };
  initialData: {
    id: string;
    claims: Array<{
      id: string;
      claimType: string;
      elements: unknown;
    }>;
    facts: Array<{
      id: string;
      statement: string;
      date: Date | null;
      category: string;
      source: string | null;
    }>;
    evidence: Array<{
      id: string;
      title: string;
      type: string;
      fileName: string | null;
      fileUrl: string | null;
    }>;
    transcripts: Array<{
      id: string;
      title: string;
      source: string;
      status: string;
      summary: string | null;
      recordedAt: Date | null;
      externalId: string | null;
      createdAt: Date;
    }>;
    timeline: Array<{
      id: string;
      date: Date;
      title: string;
      description: string | null;
    }>;
    witnesses: Array<{
      id: string;
      name: string;
      contact: string | null;
      statement: string | null;
      credibility: string | null;
    }>;
    damages: Array<{
      id: string;
      category: string;
      amount: number;
      description: string | null;
    }>;
  };
}

type FactsSecondaryPayload = Pick<
  FactsTabsProps["initialData"],
  "timeline" | "witnesses" | "damages"
>;

type IntakeDocumentsMeta = {
  total: number;
  withExtractedText: number;
};

export function FactsTabs({
  caseId,
  initialData,
  tabCounts,
}: FactsTabsProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("facts");
  const [secondary, setSecondary] = useState<FactsSecondaryPayload | null>(
    null,
  );
  const [secondaryLoading, setSecondaryLoading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [pendingSuggestion, setPendingSuggestion] =
    useState<FactsIntakeSuggestion | null>(null);
  const [pendingDocuments, setPendingDocuments] =
    useState<IntakeDocumentsMeta | null>(null);

  const factCount = initialData.facts.length;
  const docCount = initialData.evidence.length;
  const transcriptCount = initialData.transcripts.length;
  const witnessCount =
    tabCounts?.witnesses ?? initialData.witnesses.length;
  const timelineCount =
    tabCounts?.timeline ?? initialData.timeline.length;
  const damagesCount = tabCounts?.damages ?? initialData.damages.length;

  const ensureSecondary = useCallback(async () => {
    if (secondary) return secondary;
    setSecondaryLoading(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch(`/api/cases/${caseId}/facts-secondary`, {
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) {
        throw new Error("Could not load timeline, witnesses, or damages");
      }
      const data = (await res.json()) as {
        timeline: Array<{
          id: string;
          date: string;
          title: string;
          description: string | null;
        }>;
        witnesses: FactsTabsProps["initialData"]["witnesses"];
        damages: FactsTabsProps["initialData"]["damages"];
      };
      const loaded: FactsSecondaryPayload = {
        timeline: data.timeline.map((entry) => ({
          ...entry,
          date: new Date(entry.date),
        })),
        witnesses: data.witnesses,
        damages: data.damages,
      };
      setSecondary(loaded);
      return loaded;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not load timeline, witnesses, or damages",
      );
      return null;
    } finally {
      setSecondaryLoading(false);
    }
  }, [caseId, secondary]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void ensureSecondary();
    }, 400);
    return () => window.clearTimeout(handle);
  }, [ensureSecondary]);

  const timelineRows = secondary?.timeline ?? initialData.timeline;
  const witnessRows = secondary?.witnesses ?? initialData.witnesses;
  const damagesRows = secondary?.damages ?? initialData.damages;
  const readyTranscriptIds = initialData.transcripts
    .filter((t) => t.status === "READY")
    .map((t) => t.id);

  const requestIntake = async (
    narrative: string,
    options: { apply: boolean; suggestion?: FactsIntakeSuggestion },
  ) => {
    const headers = await getAuthFetchHeaders();
    const res = await fetch(`/api/cases/${caseId}/ai-intake`, {
      method: "POST",
      credentials: "same-origin",
      headers,
      body: JSON.stringify({
        narrative,
        apply: options.apply,
        includeDocuments: !options.suggestion,
        ...(options.suggestion ? { suggestion: options.suggestion } : {}),
        ...(readyTranscriptIds.length > 0 && !options.suggestion
          ? { transcriptIds: readyTranscriptIds }
          : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "AI intake failed");
    }
    return data as {
      suggestion: FactsIntakeSuggestion;
      applied?: {
        facts: number;
        timeline: number;
        witnesses: number;
        damages: number;
      };
      documents?: IntakeDocumentsMeta;
    };
  };

  const handleGenerateForReview = async (narrative: string) => {
    const data = await requestIntake(narrative, { apply: false });
    setPendingSuggestion(data.suggestion);
    setPendingDocuments(data.documents ?? null);
    setReviewOpen(true);
  };

  const handleApplyFromReview = async () => {
    if (!pendingSuggestion) return;
    setApplying(true);
    try {
      const data = await requestIntake("", {
        apply: true,
        suggestion: pendingSuggestion,
      });
      const applied = data.applied!;
      const docs = pendingDocuments;
      const docNote =
        docs && docs.total > 0
          ? ` From ${docs.total} uploaded document${docs.total === 1 ? "" : "s"}.`
          : "";
      toast.success("Added to case — review your facts", {
        description: `${applied.facts} facts, ${applied.timeline} timeline entries, ${applied.witnesses} witnesses, ${applied.damages} damages.${docNote}`,
      });
      setReviewOpen(false);
      setPendingSuggestion(null);
      setActiveTab("facts");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add to case");
    } finally {
      setApplying(false);
    }
  };

  const handleAddDirectly = async (narrative: string) => {
    const data = await requestIntake(narrative, { apply: true });
    const applied = data.applied!;
    const docs = data.documents;
    const docNote =
      docs && docs.total > 0
        ? ` Analyzed ${docs.total} uploaded document${docs.total === 1 ? "" : "s"}.`
        : "";
    toast.success("AI added case details", {
      description: `${applied.facts} facts, ${applied.timeline} timeline entries, ${applied.witnesses} witnesses, ${applied.damages} damage items.${docNote}`,
    });
    setActiveTab("facts");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <EvidenceUploadZone
        caseId={caseId}
        onUploaded={() => router.refresh()}
      />

      <NarrativeIntakeCard
        title="AI fill facts & evidence"
        description="Upload documents or import transcripts in the Transcripts tab, pick a sample prompt or add instructions, then generate for review. AI reads uploads and optional notes to build facts, timeline, witnesses, and damages."
        placeholder="Optional: e.g. focus on repair timeline and warranty claims. Leave blank if the sample prompt, uploads, or a transcript alone are enough."
        samplePrompts={FACTS_INTAKE_SAMPLE_PROMPTS}
        uploadedDocumentCount={docCount}
        allowSubmitWithoutMinNarrative={docCount > 0 || transcriptCount > 0}
        minLength={docCount > 0 || transcriptCount > 0 ? 0 : 20}
        submitLabel="Generate for review"
        secondarySubmitLabel="Add to case without review"
        onGenerate={async (narrative) => {
          try {
            await handleGenerateForReview(narrative);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "AI intake failed");
          }
        }}
        onSecondaryGenerate={async (narrative) => {
          try {
            await handleAddDirectly(narrative);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "AI intake failed");
          }
        }}
      />

      <FactsIntakeReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        suggestion={pendingSuggestion}
        documents={pendingDocuments ?? undefined}
        applying={applying}
        onConfirm={handleApplyFromReview}
      />

      <Tabs
        value={activeTab}
        onValueChange={(tab) => {
          setActiveTab(tab);
          if (
            tab === "timeline" ||
            tab === "witnesses" ||
            tab === "damages"
          ) {
            void ensureSecondary();
          }
        }}
        className="min-w-0"
      >
        <TabsList className="w-full justify-start overflow-x-auto no-scrollbar">
          <TabsTrigger value="facts">
            Facts ({factCount})
          </TabsTrigger>
          <TabsTrigger value="timeline">
            Timeline ({timelineCount})
          </TabsTrigger>
          <TabsTrigger value="transcripts">
            Transcripts ({transcriptCount})
          </TabsTrigger>
          <TabsTrigger value="documents">
            Documents ({docCount})
          </TabsTrigger>
          <TabsTrigger value="witnesses">
            Witnesses ({witnessCount})
          </TabsTrigger>
          <TabsTrigger value="damages">
            Damages ({damagesCount})
          </TabsTrigger>
          <TabsTrigger value="elements">
            Legal Elements
          </TabsTrigger>
        </TabsList>

        <TabsContent value="facts">
          <FactsTab caseId={caseId} initialFacts={initialData.facts} />
        </TabsContent>
        <TabsContent value="timeline">
          {secondaryLoading && timelineRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-500">
              Loading timeline…
            </p>
          ) : (
            <TimelineTab caseId={caseId} initialTimeline={timelineRows} />
          )}
        </TabsContent>
        <TabsContent value="transcripts">
          <TranscriptsPanel
            caseId={caseId}
            initialTranscripts={initialData.transcripts.map((t) => ({
              id: t.id,
              title: t.title,
              source: t.source,
              status: t.status,
              summary: t.summary,
              recordedAt: t.recordedAt?.toISOString() ?? null,
              externalId: t.externalId,
              createdAt: t.createdAt.toISOString(),
              preview: t.summary?.slice(0, 280),
            }))}
          />
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsTab
            key={initialData.evidence.map((item) => item.id).join(",")}
            caseId={caseId}
            initialEvidence={initialData.evidence}
          />
        </TabsContent>
        <TabsContent value="witnesses">
          {secondaryLoading && witnessRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-500">
              Loading witnesses…
            </p>
          ) : (
            <WitnessesTab caseId={caseId} initialWitnesses={witnessRows} />
          )}
        </TabsContent>
        <TabsContent value="damages">
          {secondaryLoading && damagesRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-500">
              Loading damages…
            </p>
          ) : (
            <DamagesTab caseId={caseId} initialDamages={damagesRows} />
          )}
        </TabsContent>
        <TabsContent value="elements">
          <LegalElementsTab caseId={caseId} claims={initialData.claims} />
        </TabsContent>
      </Tabs>

      <div className="flex justify-end">
        <Button className="h-11 w-full rounded-full sm:h-9 sm:w-auto" asChild>
          <Link href={`/cases/${caseId}/analysis`}>
            Continue to Legal Analysis
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
