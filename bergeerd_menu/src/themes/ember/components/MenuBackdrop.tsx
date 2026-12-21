import logo from "@/assets/LOGO-header.png";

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
      <img
        src={logo}
        alt=""
        decoding="async"
        className="w-[min(92vw,720px)] -rotate-6 object-contain opacity-[0.13] [will-change:transform]"
      />
    </div>
    {/* soft dark vignette so the dark cards sit into the red */}
    <div className="absolute inset-0 shadow-[inset_0_0_160px_hsl(0_90%_15%/0.55)]" />
  </div>
);

export default MenuBackdrop;
