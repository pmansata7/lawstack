import Link from "next/link";
import { ArrowRight } from "lucide-react";

const AUDIENCES = [
  {
    id: "law-firms",
    title: "Law firms",
    description:
      "Associates stop rebuilding the same fact matrix in Word for every new matter.",
    href: "/signup?type=law-firms",
  },
  {
    id: "in-house",
    title: "In-house",
    description:
      "Disputes get a litigation-ready file without handing everything to outside counsel day one.",
    href: "/signup?type=in-house",
  },
  {
    id: "courts",
    title: "Courts",
    description:
      "Clearer organization on the clerk’s side—fewer back-and-forth requests for missing pieces.",
    href: "/signup?type=courts",
  },
];

export function Audiences() {
  return (
    <section className="scroll-mt-20 bg-paper py-14 sm:py-20 lg:py-28" id="teams">
      <div className="container-x">
        <div className="max-w-xl">
          <p className="section-kicker">Who it’s for</p>
          <h2 className="heading-display mt-3 text-balance text-[28px] leading-[1.1] sm:text-[38px] lg:text-[42px]">
            Same workflow, different docket pressure.
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:mt-12 sm:gap-5 md:grid-cols-3">
          {AUDIENCES.map((aud) => (
            <article
              key={aud.id}
              id={aud.id}
              className="surface-card-interactive flex min-w-0 flex-col p-6 sm:p-8"
            >
              <h3 className="font-heading text-[19px] font-semibold tracking-[-0.02em] text-navy-950 sm:text-[20px]">
                {aud.title}
              </h3>
              <p className="mt-2.5 flex-1 text-[14.5px] leading-[1.65] text-ink-600 sm:mt-3 sm:text-[15px]">
                {aud.description}
              </p>
              <Link
                href={aud.href}
                className="group mt-5 inline-flex items-center gap-1.5 py-1 text-[14px] font-semibold text-navy-950 transition-colors hover:text-brand-600 sm:mt-7"
              >
                Request access
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
