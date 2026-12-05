"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";

gsap.registerPlugin(useGSAP);

const noopSubscribe = () => () => {};

/**
 * True while React hydrates server HTML (the server snapshot is used only then).
 * Captured once per mount: content that was already painted by SSR must not blink out
 * and fade back in, so entrances only play when a section mounts on the client
 * (navigation between sections, tab switches).
 */
function useMountedDuringHydration(): boolean {
  const hydrating = useSyncExternalStore(noopSubscribe, () => false, () => true);
  const [atMount] = useState(hydrating);
  return atMount;
}

/**
 * Section entrance: children marked `data-reveal` (or the wrapper itself when there are none)
 * rise 12px and fade in with a short stagger. Transform + opacity only — no layout shift,
 * nothing becomes non-interactive (no `visibility`), and props are cleared afterwards.
 * Reduced motion: nothing moves at all.
 */
export function Reveal({
  children,
  className,
  as: Tag = "div",
  stagger = 0.06,
  off = false,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "main" | "section" | "ul" | "ol";
  stagger?: number;
  /** the content runs its own entrance */
  off?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const scope = useRef<HTMLElement>(null);
  const fromSsr = useMountedDuringHydration();
  useGSAP(
    () => {
      if (fromSsr || off || !scope.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const marked = scope.current!.querySelectorAll<HTMLElement>("[data-reveal]");
        const targets = marked.length ? Array.from(marked) : [scope.current!];
        gsap.from(targets, { y: 12, opacity: 0, duration: 0.5, ease: "power3.out", stagger, clearProps: "transform,opacity" });
      });
      return () => mm.revert();
    },
    { scope },
  );
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={scope as any} className={className} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Press feedback for a decision: a drop of ink lands where the finger/pointer touched and
 * spreads in a ring (a solid pigment disc — no gradients). Keyboard presses drop it in the
 * centre. Reduced motion: nothing. The disc is pointer-transparent and removes itself.
 * The host needs `relative overflow-hidden isolate`.
 */
export function inkDrop(host: HTMLElement, at?: { x: number; y: number }) {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = host.getBoundingClientRect();
  const x = at ? at.x - box.left : box.width / 2;
  const y = at ? at.y - box.top : box.height / 2;
  const r = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
  const drop = document.createElement("span");
  drop.setAttribute("aria-hidden", "true");
  Object.assign(drop.style, {
    position: "absolute",
    left: `${x - r}px`,
    top: `${y - r}px`,
    width: `${r * 2}px`,
    height: `${r * 2}px`,
    borderRadius: "50%",
    background: "var(--ink-pool)",
    pointerEvents: "none",
    zIndex: "-1",
  });
  host.appendChild(drop);
  gsap.fromTo(
    drop,
    { scale: 0.02, opacity: 0.22 },
    { scale: 1, opacity: 0, duration: 0.65, ease: "power2.out", onComplete: () => drop.remove() },
  );
}
