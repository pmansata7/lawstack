const STATS = [
  {
    value: "60%",
    label: "less time on first drafts",
    note: "Based on design-partner interviews",
  },
  {
    value: "Earlier",
    label: "visibility into 12(b)(6) gaps",
    note: "Before service, not after",
  },
  {
    value: "One",
    label: "source of truth per case",
    note: "Facts through export",
  },
];

export function Stats() {
  return (
    <section className="bg-paper py-8 lg:py-12">
      <div className="container-x">
        <div className="overflow-hidden rounded-[2rem] bg-navy-950 px-7 py-14 text-white shadow-soft sm:px-12 lg:px-16 lg:py-20">
          <div className="max-w-xl">
            <p className="text-[13px] font-semibold text-brand-200">
              Built for rigor
            </p>
            <h2 className="mt-3 font-heading text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[38px]">
              Measure what matters before you file.
            </h2>
            <p className="mt-4 text-[16px] leading-[1.65] text-white/75">
              Teams use Lawstack to catch thin allegations early and ship
              cleaner first filings.
            </p>
          </div>

          <dl className="mt-12 grid gap-4 md:grid-cols-3">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl bg-white/[0.06] p-6 backdrop-blur-xs"
              >
                <dt className="font-heading text-[36px] font-bold leading-none tracking-[-0.03em] sm:text-[42px]">
                  {stat.value}
                </dt>
                <dd className="mt-3 text-[15px] font-medium text-white">
                  {stat.label}
                </dd>
                <p className="mt-1.5 text-[12px] text-white/55">
                  {stat.note}
                </p>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
