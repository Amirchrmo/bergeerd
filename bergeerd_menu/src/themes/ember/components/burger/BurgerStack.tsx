import { useMemo, type CSSProperties } from "react";
import type { BurgerRecipe } from "@/themes/ember/lib/burgerLayers";
import { cn } from "@/lib/utils";
import { LAYERS, VB_W, type Layer } from "./layers";

/** Height of the drawing, in the layers' units (its width is VB_W). */
const VIEW_H = 340;
/** Largest gap between two layers that have come apart. */
const MAX_GAP = 30;
/** Degrees each layer leans once it is in the air, so they do not look stamped. */
const TILTS = [-2.2, 1.6, -1.2, 1.9, -1.6, 1.1];

interface Placed {
  layer: Layer;
  label: string;
  stacked: number;
  exploded: number;
}

function layout(recipe: BurgerRecipe): Placed[] {
  const layers = recipe.layers.map((l) => LAYERS[l.kind]);
  const n = layers.length;
  const lines: number[] = [];
  let y = 0;
  for (const l of layers) {
    lines.push(y);
    y += l.t;
  }
  const top = -layers[0].top;
  const bottom = lines[n - 1] + layers[n - 1].bottom;
  const gap = Math.max(4, Math.min(MAX_GAP, (VIEW_H - 16 - (bottom - top)) / (n - 1)));
  const offset = VIEW_H / 2 - (top + bottom) / 2;
  return layers.map((layer, i) => ({
    layer,
    label: recipe.layers[i].label,
    stacked: lines[i] + offset,
    exploded: lines[i] + offset + (i - (n - 1) / 2) * gap,
  }));
}

/**
 * A burger built from pictures of its layers, which come apart and fall back
 * together. React only switches the class; the movement is CSS transitions of
 * `transform` (index.css), which the browser runs without repainting anything.
 */
const BurgerStack = ({
  recipe,
  open,
  className,
}: {
  recipe: BurgerRecipe;
  open: boolean;
  className?: string;
}) => {
  const placed = useMemo(() => layout(recipe), [recipe]);
  const n = placed.length;

  return (
    <div
      className={cn("burger-stack relative", open && "is-open", className)}
      style={{ aspectRatio: `${VB_W} / ${VIEW_H}` }}
    >
      {/* Bottom-up, so that upper layers cover the ones beneath. */}
      {placed
        .map(({ layer, stacked, exploded }, i) => {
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
                  "--tilt": `${i === n - 1 ? 0 : TILTS[i % TILTS.length]}deg`,
                  "--from-top": i,
                  "--from-bottom": n - 1 - i,
                } as CSSProperties
              }
            />
          );
        })
        .reverse()}

      {placed.map(({ layer, label, exploded }, i) =>
        label ? (
          <span
            key={i}
            dir="ltr"
            className="burger-label pointer-events-none absolute left-[88%] flex items-center gap-1.5 whitespace-nowrap"
            style={
              { top: `${((exploded + layer.labelDy) / VIEW_H) * 100}%`, "--from-top": i } as CSSProperties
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
