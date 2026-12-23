import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DesignPartner() {
  return (
    <section
      id="design-partner"
      className="scroll-mt-20 bg-surface/65 py-20 lg:py-24"
    >
      <div className="container-x">
        <div className="surface-card-lg flex flex-col justify-between gap-8 p-8 sm:p-12 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="section-kicker">Design partners</p>
            <h2 className="heading-display mt-3 text-[28px] leading-[1.12] sm:text-[34px]">
              Help shape the product—and get in early.
            </h2>
            <p className="mt-3.5 text-[15.5px] leading-[1.68] text-ink-600">
              We work with a small set of firms and courts on real matters. If
              that sounds like you, tell us what your docket needs.
            </p>
          </div>
          <div className="shrink-0">
            <Button
              className="h-12 rounded-full bg-navy-950 px-7 text-[14px] font-semibold text-white shadow-soft hover:bg-navy-900"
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
