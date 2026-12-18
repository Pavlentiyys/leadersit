"use client";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * The landing's one orchestration, by data attributes on server-rendered markup:
 *  (the hero's entrance is CSS, see globals.css: it must run from the first paint, not from hydration)
 *  - problem: the three pains land one after another as you read down (story);
 *  - solution: the line between theory, scene and quiz draws with the scroll (sequence);
 *  - weeks: the course rail fills week by week as it passes (progress).
 * Everything is visible without JS; under reduced motion nothing moves.
 */
export function LandingMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      ScrollTrigger.batch("[data-problem-item]", {
        start: "top 85%",
        once: true,
        onEnter: (els) => gsap.from(els, { y: 32, autoAlpha: 0, duration: 0.8, ease: "expo.out", stagger: 0.14 }),
      });

      const steps = document.querySelector("[data-steps]");
      if (steps) {
        gsap.fromTo(
          "[data-steps-line]",
          { scaleX: 0 },
          { scaleX: 1, ease: "none", scrollTrigger: { trigger: steps, start: "top 75%", end: "bottom 55%", scrub: 0.6 } },
        );
        gsap.from("[data-step]", { y: 24, autoAlpha: 0, duration: 0.7, ease: "expo.out", stagger: 0.18, scrollTrigger: { trigger: steps, start: "top 80%", once: true } });
      }

      const rail = document.querySelector("[data-rail]");
      if (rail) {
        gsap.fromTo(
          "[data-rail-fill]",
          { scaleX: 0 },
          { scaleX: 1, ease: "none", scrollTrigger: { trigger: rail, start: "top 80%", end: "bottom 45%", scrub: 0.6 } },
        );
      }
    });
    return () => mm.revert();
  });
  return null;
}
