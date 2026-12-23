import { LOGO, LOGO_LARGE } from "@/assets/brand";

/**
 * Brand-red panel behind the menu, with the mascot logo as a large
 * watermark. The watermark layer is sticky, so the logo stays in view for
 * the whole menu while the cards scroll over it. The panel's rounded ends
 * echo the hero, which shrinks into a rounded red card as it scrolls away.
 */
const MenuBackdrop = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-2 inset-y-0 rounded-[2.5rem] bg-brand [overflow:clip] md:inset-x-4 md:rounded-[3.5rem]"
  >
    {/* depth: lighter centre, darker edges */}
    <div className="absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_30%,hsl(2_95%_52%),transparent_70%)]" />
    <div className="halftone absolute inset-0 opacity-40" />
    <div className="sticky top-0 grid h-[100svh] w-full place-items-center">
      {/* So faint that phones can use the small logo they already have. */}
      <picture className="contents">
        <source media="(max-width: 767px)" srcSet={LOGO} />
        <img
          src={LOGO_LARGE}
          alt=""
          decoding="async"
          className="w-[min(92vw,720px)] -rotate-6 object-contain opacity-[0.13] [will-change:transform]"
        />
      </picture>
    </div>
    <Vignette />
  </div>
);

/** Falloff of a 160px blurred shadow (a Gaussian tail), every 20px. */
const FALLOFF = [0.5, 0.4013, 0.3085, 0.2266, 0.1587, 0.1056, 0.0668, 0.0401, 0.0228, 0.0122, 0.0062, 0.003, 0]
  .map((a, i) => `hsl(0 90% 15% / ${(a * 0.55).toFixed(4)}) ${i * 20}px`)
  .join(", ");
const SHADOW = "absolute inset-x-0 h-[960px] shadow-[inset_0_0_160px_hsl(0_90%_15%/0.55)]";

/**
 * Soft dark vignette so the dark cards sit into the red: an inner shadow of
 * the whole panel. As a single box-shadow the blur is recomputed for every
 * strip of the ~9000px panel, which makes phones stutter while scrolling. So
 * only the two ends are real shadows; between them the shadow only varies
 * sideways, and plain gradients draw the same thing.
 */
const Vignette = () => (
  <>
    <div className="absolute inset-x-0 top-0 h-[480px] overflow-hidden">
      <div className={`${SHADOW} top-0`} />
    </div>
    <div
      className="absolute inset-x-0 bottom-[480px] top-[480px]"
      style={{
        background: `linear-gradient(to right, ${FALLOFF}), linear-gradient(to left, ${FALLOFF})`,
      }}
    />
    <div className="absolute inset-x-0 bottom-0 h-[480px] overflow-hidden">
      <div className={`${SHADOW} bottom-0`} />
    </div>
  </>
);

export default MenuBackdrop;
