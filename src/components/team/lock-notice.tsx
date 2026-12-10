import { LockSimple } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

/** FR-14: says that editing is off and why. */
export function LockNotice({ children, reason }: { children: ReactNode; reason?: string | null }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-[var(--radius-sheet)] border-[1.5px] border-ink-pool/30 bg-bath p-4 text-ink">
      <LockSimple size={22} weight="fill" className="mt-0.5 shrink-0 text-ink-pool" aria-hidden="true" />
      <div>
        <p className="font-semibold">{children}</p>
        {reason ? <p className="mt-0.5">Причина: {reason}</p> : null}
      </div>
    </div>
  );
}
