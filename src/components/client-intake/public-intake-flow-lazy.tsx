"use client";

import { useEffect, useState } from "react";
import {
  PublicIntakeFlow,
  type PublicIntakeFlowProps,
} from "@/components/client-intake/public-intake-flow";
import { PublicIntakeAccessGate } from "@/components/client-intake/public-intake-access-gate";
import type { IntakeMeta } from "@/components/client-intake/use-public-intake";
import {
  onIntakeAccessRequired,
  startIntakeAccess,
} from "@/lib/client-intake/intake-access-client";

export type PublicIntakeAccessBoundaryProps = PublicIntakeFlowProps & {
  /** The server found the intake already started, so it sent no intake data. */
  accessLocked?: boolean;
};

/**
 * Entry point for the client intake page. An intake that has not been opened before
 * renders right away and reports that it is now open. An intake opened earlier renders
 * the access gate until this tab proves access with its ticket or the emailed code.
 */
export function PublicIntakeFlowLazy({
  accessLocked = false,
  ...flowProps
}: PublicIntakeAccessBoundaryProps) {
  const { token, initialUnavailable } = flowProps;
  const [locked, setLocked] = useState(accessLocked);
  const [unlockedMeta, setUnlockedMeta] = useState<IntakeMeta | null>(null);

  useEffect(() => onIntakeAccessRequired(token, () => setLocked(true)), [token]);

  useEffect(() => {
    if (accessLocked || initialUnavailable) return;
    let cancelled = false;
    void startIntakeAccess(token).then((started) => {
      if (!cancelled && started.locked) setLocked(true);
    });
    return () => {
      cancelled = true;
    };
  }, [token, accessLocked, initialUnavailable]);

  if (locked) {
    return (
      <PublicIntakeAccessGate
        token={token}
        onUnlocked={(meta) => {
          setUnlockedMeta(meta);
          setLocked(false);
        }}
      />
    );
  }

  return <PublicIntakeFlow {...flowProps} initialMeta={unlockedMeta ?? flowProps.initialMeta} />;
}
