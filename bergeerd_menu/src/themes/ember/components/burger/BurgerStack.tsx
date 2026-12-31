import { useMemo, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { layout, VB_W, VIEW_H, type BurgerLayer } from "./layers";

/**
 * A burger built from pictures of its layers, which come apart and fall back
 * together. React only switches the class; the movement is CSS transitions of
 * `transform` (index.css), which the browser runs without repainting anything.
 */
const BurgerStack = ({
  layers,
  open,
  className,
}: {
  /** Top to bottom. */
  layers: BurgerLayer[];
  open: boolean;
  className?: string;
}) => {
  const placed = useMemo(() => layout(layers), [layers]);
  const n = placed.length;

  return (
    <div
      className={cn("burger-stack relative", open && "is-open", className)}
      style={{ aspectRatio: `${VB_W} / ${VIEW_H}` }}
    >
      {/* Bottom-up, so that upper layers cover the ones beneath. */}
      {placed
        .map(({ layer, stacked, exploded, tilt }, i) => {
          const height = layer.top + layer.bottom;
          return (
            <img
              key={i}
              src={layer.src}
              alt=""
              draggable={false}
              className="burger-layer absolute left-0 w-full max-w-none"
              style={
                {
                  top: `${((stacked - layer.top) / VIEW_H) * 100}%`,
                  height: `${(height / VIEW_H) * 100}%`,
                  // Percentages of the picture's own height.
                  "--dy": `${((exploded - stacked) / height) * 100}%`,
                  "--tilt": `${tilt}deg`,
                  "--from-top": i,
                  "--from-bottom": n - 1 - i,
                } as CSSProperties
              }
            />
          );
        })
        .reverse()}

      {placed.map(({ label, labelY }, i) =>
        label ? (
          <span
            key={i}
            dir="ltr"
            className="burger-label pointer-events-none absolute left-[88%] flex items-center gap-1.5 whitespace-nowrap"
            style={
              { top: `${(labelY / VIEW_H) * 100}%`, "--from-top": i } as CSSProperties
            }
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold shadow-[0_0_0_3px_hsl(var(--gold)/0.25)]" />
            <span className="h-px w-3 shrink-0 bg-gold/60 sm:w-5" />
            <span
              dir="rtl"
              className="rounded-full border border-white/10 bg-black/55 px-2.5 py-1 font-body text-[11px] font-medium leading-none text-cream sm:text-xs"
            >
              {label}
            </span>
          </span>
        ) : null,
      )}
    </div>
  );
};

export default BurgerStack;
