import {
  PublicIntakeFlow,
  type PublicIntakeFlowProps,
} from "@/components/client-intake/public-intake-flow";

/** Renders PublicIntakeFlow directly without an extra lazy JS waterfall on first paint. */
export function PublicIntakeFlowLazy(props: PublicIntakeFlowProps) {
  return <PublicIntakeFlow {...props} />;
}