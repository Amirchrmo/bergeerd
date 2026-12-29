import { useEffect, type RefObject } from "react";

/**
 * Marks an element `is-idle` while it is off the screen, which pauses the
 * endless CSS animations inside it (index.css). Browsers keep running those
 * otherwise, and a phone then redraws while nothing on it moves.
 */
export function useIdle(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) =>
      el.classList.toggle("is-idle", !entry.isIntersecting),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}
