import { useEffect, useState } from "react";
import { LOGO_ANIMATED, LOGO_STILL } from "@/assets/brand";

/**
 * The intro is static HTML in index.html, visible before any JavaScript runs.
 * This lifts it once the page behind it is ready.
 */

/** How long the intro stays up at least, counted from when it was first drawn. */
const MIN_SHOWN = 1200;
/** Longest extra wait for the hero's mascot on a slow connection. */
const MASCOT_WAIT = 1500;
/** Matches the transition of #intro.lift. */
const LIFT = 850;

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Resolves once the image can be drawn, or has failed to load. */
function loadImage(src: string): Promise<boolean> {
  const img = new Image();
  img.fetchPriority = "high";
  img.src = src;
  return img.decode().then(
    () => true,
    () => false,
  );
}

/**
 * The hero's waving mascot; false if it should not or cannot be shown. Asked
 * for as soon as this file runs: the page's first render takes a slow phone
 * most of a second, which the download can use.
 */
export const mascotAnimation: Promise<boolean> =
  document.getElementById("intro") && !prefersReducedMotion() ? loadImage(LOGO_ANIMATED) : Promise.resolve(false);

export const removeIntro = () => document.getElementById("intro")?.remove();

/** True once the intro has started lifting; the hero's entrance starts then. */
export function useIntro(): boolean {
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const reduced = prefersReducedMotion();
    const drawnAt = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const left = reduced ? 0 : Math.max(0, drawnAt + MIN_SHOWN - performance.now());

    (async () => {
      await Promise.all([wait(left), Promise.race([loadImage(LOGO_STILL), wait(MASCOT_WAIT)])]);
      if (cancelled) return;
      document.getElementById("intro")?.classList.add("lift");
      setDone(true);
      await wait(reduced ? 0 : LIFT);
      removeIntro();
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return done;
}
