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
    <section className="bg-surface/65 py-14 sm:py-20 lg:py-28">
      <div className="container-x">
        <div className="grid grid-cols-1 gap-9 sm:gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <p className="section-kicker">From intake to filing</p>
            <h2 className="heading-display mt-3 text-balance text-[28px] leading-[1.1] sm:text-[38px] lg:text-[42px]">
              Pleadings built from the record up.
            </h2>
            <p className="mt-4 max-w-md text-pretty text-[15px] leading-[1.68] text-ink-600 sm:mt-5 sm:text-[16px] sm:leading-[1.7]">
              Most tools start with a blank Word doc. Lawstack starts with what
              happened, what you can prove, and what the rule requires.
            </p>
          </div>

          <ol className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
            {PILLARS.map((item) => (
              <li
                key={item.title}
                className="surface-card flex min-w-0 flex-col p-5 sm:p-7"
              >
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 font-heading text-[12px] font-semibold tabular-nums text-brand-600"
                  aria-hidden
                >
                  {item.number}
                </span>
                <h3 className="mt-4 font-heading text-[17px] font-semibold tracking-[-0.02em] text-navy-950 sm:mt-5 sm:text-[18px]">
                  {item.title}
                </h3>
                <p className="mt-2 text-[14px] leading-[1.65] text-ink-600 sm:mt-2.5 sm:text-[14.5px]">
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
