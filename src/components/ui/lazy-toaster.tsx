"use client";

import dynamic from "next/dynamic";

/** `ssr: false` is only allowed in Client Components, so the root layout uses this. */
export const LazyToaster = dynamic(
  () => import("@/components/ui/sonner").then((m) => m.Toaster),
  { ssr: false },
);
