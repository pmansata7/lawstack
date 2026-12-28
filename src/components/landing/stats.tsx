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
    <section className="bg-paper py-6 sm:py-8 lg:py-12">
      <div className="container-x">
        <div className="overflow-hidden rounded-[1.75rem] bg-navy-950 px-5 py-10 text-white shadow-soft sm:rounded-[2rem] sm:px-12 sm:py-14 lg:px-16 lg:py-20">
          <div className="max-w-xl">
            <p className="text-[13px] font-semibold text-brand-200">
              Built for rigor
            </p>
            <h2 className="mt-3 font-heading text-[26px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[38px] sm:leading-[1.1]">
              Measure what matters before you file.
            </h2>
            <p className="mt-3.5 text-[15px] leading-[1.65] text-white/75 sm:mt-4 sm:text-[16px]">
              Teams use Lawstack to catch thin allegations early and ship
              cleaner first filings.
            </p>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-3.5 sm:mt-12 sm:gap-4 md:grid-cols-3">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="min-w-0 rounded-2xl bg-white/[0.06] p-5 backdrop-blur-xs sm:p-6"
              >
                <dt className="font-heading text-[32px] font-semibold leading-none tracking-[-0.03em] sm:text-[42px]">
                  {stat.value}
                </dt>
                <dd className="mt-2.5 text-[14.5px] font-medium text-white sm:mt-3 sm:text-[15px]">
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
