import Link from "next/link";
import { Scale } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({
  href = "/",
  className,
  showWordmark = true,
}: {
  href?: string;
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2 text-navy-950 transition-opacity hover:opacity-90 sm:gap-2.5",
        className,
      )}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-white shadow-xs">
        <Scale className="h-4 w-4" strokeWidth={2} />
      </span>
      {showWordmark && (
        <span className="font-heading text-[16px] font-bold tracking-[-0.03em] sm:text-[17px]">
          Lawstack
        </span>
      )}
    </Link>
  );
}
