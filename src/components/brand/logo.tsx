import Link from "next/link";
import {
  MARK_BARS,
  MARK_HEIGHT,
  MARK_LEFT_PAN,
  MARK_RIGHT_PAN,
  MARK_STRINGS,
  MARK_STRING_WIDTH,
  MARK_WIDTH,
} from "@/lib/brand/mark";
import { cn } from "@/lib/utils";

type Ground = "light" | "dark";

/** The brand guide sets 24px as the smallest height for the mark on its own. */
function LogoMark({ ground, className }: { ground: Ground; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${MARK_WIDTH} ${MARK_HEIGHT}`}
      aria-hidden="true"
      className={cn("h-6.5 w-auto shrink-0", className)}
    >
      <g fill="currentColor">
        {MARK_BARS.map((bar) => (
          <rect key={`${bar.x}-${bar.y}`} {...bar} />
        ))}
        <path
          d={MARK_STRINGS}
          fill="none"
          stroke="currentColor"
          strokeWidth={MARK_STRING_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect {...MARK_RIGHT_PAN} />
      </g>
      <rect
        {...MARK_LEFT_PAN}
        className={ground === "dark" ? "fill-brand-400" : "fill-brand-600"}
      />
    </svg>
  );
}

export function Logo({
  href = "/",
  className,
  showWordmark = true,
  ground = "light",
}: {
  href?: string;
  className?: string;
  showWordmark?: boolean;
  /** Surface the logo sits on: picks the navy or white version of the mark. */
  ground?: Ground;
}) {
  return (
    <Link
      href={href}
      aria-label={showWordmark ? undefined : "Lawstack"}
      className={cn(
        "inline-flex items-center gap-3.5 transition-opacity hover:opacity-90",
        ground === "dark" ? "text-white" : "text-navy-950",
        className,
      )}
    >
      <LogoMark ground={ground} />
      {showWordmark && (
        <span className="font-heading text-[17px] leading-none font-semibold tracking-[-0.027em]">
          Lawstack
        </span>
      )}
    </Link>
  );
}
