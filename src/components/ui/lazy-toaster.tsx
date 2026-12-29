"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ToasterProps } from "sonner";

const DynamicToaster = dynamic(
  () => import("@/components/ui/sonner").then((m) => m.Toaster),
  { ssr: false },
);

/**
 * `ssr: false` is only allowed in Client Components, so the root layout uses this.
 * Skip downloading Sonner on the static marketing home page `/` where no toasts fire.
 */
export function LazyToaster(props: ToasterProps) {
  const pathname = usePathname();
  if (pathname === "/") {
    return null;
  }
  return <DynamicToaster {...props} />;
}
