import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DesignPartner() {
  return (
    <section
      id="design-partner"
      className="scroll-mt-20 bg-surface/65 py-14 sm:py-20 lg:py-24"
    >
      <div className="container-x">
        <div className="surface-card-lg flex flex-col justify-between gap-6 p-6 sm:gap-8 sm:p-12 lg:flex-row lg:items-center">
          <div className="min-w-0 max-w-xl">
            <p className="section-kicker">Design partners</p>
            <h2 className="heading-display mt-3 text-[25px] leading-[1.14] sm:text-[34px] sm:leading-[1.12]">
              Help shape the product—and get in early.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.65] text-ink-600 sm:mt-3.5 sm:text-[15.5px] sm:leading-[1.68]">
              We work with a small set of firms and courts on real matters. If
              that sounds like you, tell us what your docket needs.
            </p>
          </div>
          <div className="w-full shrink-0 sm:w-auto">
            <Button
              className="h-12 w-full rounded-full bg-navy-950 px-7 text-[14px] font-semibold text-white shadow-soft hover:bg-navy-900 sm:w-auto"
              asChild
            >
              <Link href="/signup?partner=1">
                Apply as a partner
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
