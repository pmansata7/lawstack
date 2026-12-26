const VALUE_PROPS = [
  {
    title: "One case thread",
    description: "Facts, evidence, analysis, and draft live in the same file.",
  },
  {
    title: "Element mapping",
    description: "See what is proved, thin, or missing before you file.",
  },
  {
    title: "Less rework",
    description: "Export a structured complaint instead of rebuilding from notes.",
  },
  {
    title: "Team-ready",
    description: "Built for firms, in-house teams, and court staff workflows.",
  },
];

export function ValueProps() {
  return (
    <section className="bg-paper py-12 sm:py-16 lg:py-20">
      <div className="container-x">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {VALUE_PROPS.map((prop) => (
            <div
              key={prop.title}
              className="min-w-0 rounded-2xl bg-surface/80 p-5 transition-colors hover:bg-surface sm:p-6"
            >
              <h3 className="font-heading text-[15px] font-semibold tracking-[-0.015em] text-navy-950">
                {prop.title}
              </h3>
              <p className="mt-2 text-[14px] leading-[1.6] text-ink-600">
                {prop.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
