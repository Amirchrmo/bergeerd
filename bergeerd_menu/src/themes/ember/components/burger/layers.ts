import metrics from "@/assets/web/layers/metrics.json";
import type { BurgerRecipe, LayerKind } from "@/themes/ember/lib/burgerLayers";

/**
 * Pictures of the burger layers, rendered to look like the menu's own photos
 * (scripts/burger-layers.py).
 *
 * All share one scale: a picture is 240 units wide and shows its layer from
 * slightly above. Its line is the centre of the layer's top face; `top` and
 * `bottom` are how far the picture reaches above and below that line, and `t`
 * is how far below it the next layer rests.
 */
export interface Layer {
  src: string;
  t: number;
  top: number;
  bottom: number;
  /** Where the label points, from the line. */
  labelDy: number;
}

export const VB_W = 240;

const pictures = import.meta.glob<string>("@/assets/web/layers/*.webp", { eager: true, import: "default" });

export const LAYERS = Object.fromEntries(
  Object.entries(metrics).map(([kind, m]) => [
    kind,
    {
      ...m,
      src: Object.entries(pictures).find(([path]) => path.endsWith(`/${kind}.webp`))![1],
      labelDy: kind.endsWith("Top") ? -0.45 * m.top : m.t / 2,
    },
  ]),
) as Record<LayerKind, Layer>;

/** Longest a burger waits for its pictures before it opens without them. */
const PATIENCE = 8000;
const loading = new Map<LayerKind, Promise<unknown>>();
const ready = new Set<LayerKind>();

/**
 * Fetches and decodes a burger's layers, so that they can move at once.
 * `now`: a visitor is waiting for them, so they go before anything else.
 */
export function loadLayers(recipe: BurgerRecipe, now = false): Promise<unknown> {
  const pending = recipe.layers.map(({ kind }) => {
    let picture = loading.get(kind);
    if (!picture || (now && !ready.has(kind))) {
      const img = new Image();
      img.fetchPriority = now ? "high" : "low";
      img.src = LAYERS[kind].src;
      picture = img.decode().then(
        () => ready.add(kind),
        () => loading.delete(kind), // try again next time
      );
      loading.set(kind, picture);
    }
    return picture;
  });
  return Promise.race([Promise.all(pending), new Promise((done) => setTimeout(done, PATIENCE))]);
}
