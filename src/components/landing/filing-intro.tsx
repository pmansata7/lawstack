const PILLARS = [
  {
    number: "01",
    title: "Fact-driven structure",
    body: "Each allegation points to a fact row in the record—not a blank paragraph.",
  },
  {
    number: "02",
    title: "Evidence on the line",
    body: "Documents, witnesses, and dates stay attached to the elements you must prove.",
  },
  {
    number: "03",
    title: "Procedure baked in",
    body: "Caption, parties, jurisdiction, and prayer follow the format clerks expect.",
  },
  {
    number: "04",
    title: "Motion-aware review",
    body: "Gap checks against Iqbal/Twombly before you export—not after a 12(b)(6).",
  },
];

export function FilingIntro() {
  return (
    <section className="bg-surface/65 py-20 lg:py-28">
      <div className="container-x">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <p className="section-kicker">From intake to filing</p>
            <h2 className="heading-display mt-3 text-balance text-[32px] leading-[1.1] sm:text-[38px] lg:text-[42px]">
              Pleadings built from the record up.
            </h2>
            <p className="mt-5 max-w-md text-pretty text-[16px] leading-[1.7] text-ink-600">
              Most tools start with a blank Word doc. Lawstack starts with what
              happened, what you can prove, and what the rule requires.
            </p>
          </div>

          <ol className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map((item) => (
              <li
                key={item.title}
                className="surface-card flex flex-col p-6 sm:p-7"
              >
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 font-heading text-[12px] font-bold tabular-nums text-brand-600"
                  aria-hidden
                >
                  {item.number}
                </span>
                <h3 className="mt-5 font-heading text-[18px] font-semibold tracking-[-0.02em] text-navy-950">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-[1.65] text-ink-600">
                  {item.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
