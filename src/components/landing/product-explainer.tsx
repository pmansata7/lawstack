import { ExplainerVideo } from "@/components/landing/explainer-video";

const OVERVIEW_VIDEO = {
  src: "/marketing/explainer-videos/lawstack-explainer-overview.mp4",
  poster: "/marketing/explainer-videos/poster-overview.webp",
} as const;

export function ProductExplainer() {
  return (
    <section
      id="product-video"
      aria-labelledby="product-video-heading"
      className="scroll-mt-20 border-y border-navy-950/6 bg-paper py-12 sm:py-16 lg:py-20"
    >
      <div className="container-x">
        <div className="mx-auto max-w-3xl text-center">
          <p className="section-kicker">One-minute overview</p>
          <h2
            id="product-video-heading"
            className="heading-display mt-3 text-balance text-[26px] leading-[1.12] sm:text-[34px]"
          >
            See the workspace, not a slide deck.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-pretty text-[15px] leading-[1.65] text-ink-600">
            How facts, evidence, and draft pleadings stay linked—from intake
            through export.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-4xl sm:mt-10">
          <ExplainerVideo
            src={OVERVIEW_VIDEO.src}
            poster={OVERVIEW_VIDEO.poster}
            title="Lawstack product overview"
            description="~54 seconds · sound on"
          />
        </div>
      </div>
    </section>
  );
}