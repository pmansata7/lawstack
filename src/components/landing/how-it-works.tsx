import { ExplainerVideo } from "@/components/landing/explainer-video";

const WORKFLOW_VIDEO = {
  src: "/marketing/explainer-videos/lawstack-explainer-workflow.mp4",
  poster: "/marketing/explainer-videos/poster-overview.webp",
} as const;

const STEPS = [
  {
    number: "01",
    title: "Open the matter",
    description:
      "Parties, court, and claims—pulled from templates, not scratch.",
  },
  {
    number: "02",
    title: "Build the record",
    description:
      "Timeline, uploads, witnesses, damages—each item tagged to the file.",
  },
  {
    number: "03",
    title: "Stress-test the theory",
    description:
      "Map facts to elements; flag gaps before opposing counsel does.",
  },
  {
    number: "04",
    title: "Draft the pleading",
    description:
      "Generate a structured complaint with citations where you need them.",
  },
  {
    number: "05",
    title: "Review and export",
    description:
      "Comments, revisions, PDF/DOCX—then file with confidence.",
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 bg-paper py-14 sm:py-20 lg:py-28"
    >
      <div className="container-x">
        <div className="max-w-xl">
          <p className="section-kicker">Process</p>
          <h2 className="heading-display mt-3 text-balance text-[28px] leading-[1.1] sm:text-[38px] lg:text-[42px]">
            Five stops from intake to export.
          </h2>
        </div>

        <ol className="mt-8 grid grid-cols-1 gap-3.5 sm:mt-12 sm:gap-4 md:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="surface-card flex min-w-0 flex-col p-5 sm:p-6"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-navy-950 font-heading text-[12px] font-semibold tabular-nums text-white">
                {step.number}
              </span>
              <h3 className="mt-4 font-heading text-[17px] font-semibold tracking-[-0.02em] text-navy-950 sm:mt-5">
                {step.title}
              </h3>
              <p className="mt-2 text-[14px] leading-[1.6] text-ink-600 sm:mt-2.5">
                {step.description}
              </p>
            </li>
          ))}
        </ol>

        <div className="mx-auto mt-10 max-w-3xl sm:mt-14">
          <p className="mb-4 text-center text-[13px] font-semibold tracking-wide text-ink-500">
            Walk through the five stops
          </p>
          <ExplainerVideo
            src={WORKFLOW_VIDEO.src}
            poster={WORKFLOW_VIDEO.poster}
            title="Lawstack workflow explainer"
            description="~42 seconds · sound on"
          />
        </div>
      </div>
    </section>
  );
}
