/**
 * The burger layers: their pictures, names and place in the stack. The admin
 * panel imports this file for its layer editor, so it must only import from
 * this package's files, by relative path.
 */
import metrics from "../../../../assets/web/layers/metrics.json";

/** Every layer there is a picture of. */
export type LayerKind = keyof typeof metrics;

/** One layer of a menu item, as chosen in the admin panel. */
export interface BurgerLayer {
  kind: LayerKind;
  /** Persian label shown next to the layer when the burger is opened. */
  label: string;
}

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

const pictures = import.meta.glob<string>("../../../../assets/web/layers/*.webp", {
  eager: true,
  import: "default",
});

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

/** The layers this copy of the site has a picture of; newer ones are left out. */
export function knownLayers(layers: { kind: string; label: string }[] | null | undefined): BurgerLayer[] {
  return (layers ?? []).filter((l): l is BurgerLayer => Object.keys(LAYERS).includes(l.kind));
}

/** Width and height of the drawing, in the layers' units. */
export const VB_W = 240;
export const VIEW_H = 340;
/** Largest gap between two layers that have come apart. */
const MAX_GAP = 30;
/** Degrees each layer leans once it is in the air, so they do not look stamped. */
const TILTS = [-2.2, 1.6, -1.2, 1.9, -1.6, 1.1];
/** Least distance between two labels: their height on a small phone. */
const LABEL_GAP = 22;

export interface Placed {
  layer: Layer;
  label: string;
  /** The layer's line while the burger is closed, and once it is open. */
  stacked: number;
  exploded: number;
  tilt: number;
  /** Middle of the label, once the burger is open. */
  labelY: number;
}

/** Stacks the layers, given top to bottom, in the middle of the drawing. */
export function layout(burger: BurgerLayer[]): Placed[] {
  const layers = burger.map((l) => LAYERS[l.kind]);
  const n = layers.length;
  if (n === 0) return [];
  const lines: number[] = [];
  let y = 0;
  for (const l of layers) {
    lines.push(y);
    y += l.t;
  }
  const top = Math.min(...layers.map((l, i) => lines[i] - l.top));
  const bottom = Math.max(...layers.map((l, i) => lines[i] + l.bottom));
  const gap = n > 1 ? Math.max(4, Math.min(MAX_GAP, (VIEW_H - 16 - (bottom - top)) / (n - 1))) : 0;
  const offset = VIEW_H / 2 - (top + bottom) / 2;
  const exploded = lines.map((line, i) => line + offset + (i - (n - 1) / 2) * gap);
  const labelY = spread(
    layers.map((l, i) => exploded[i] + l.labelDy),
    burger.map((l) => l.label !== ""),
  );
  return layers.map((layer, i) => ({
    layer,
    label: burger[i].label,
    stacked: lines[i] + offset,
    exploded: exploded[i],
    labelY: labelY[i],
    tilt: i === n - 1 ? 0 : TILTS[i % TILTS.length],
  }));
}

/** Moves labels that would cover each other apart, each pair by the same amount. */
function spread(at: number[], used: boolean[]): number[] {
  const y = [...at];
  const shown = y.map((_, i) => i).filter((i) => used[i]);
  for (let round = 0, moved = true; moved && round < 500; round++) {
    moved = false;
    for (let k = 1; k < shown.length; k++) {
      const [a, b] = [shown[k - 1], shown[k]];
      const missing = LABEL_GAP - (y[b] - y[a]);
      if (missing > 0.1) {
        y[a] -= missing / 2;
        y[b] += missing / 2;
        moved = true;
      }
    }
  }
  return y;
}

/** Longest a burger waits for its pictures before it opens without them. */
const PATIENCE = 8000;
const loading = new Map<LayerKind, Promise<unknown>>();
const ready = new Set<LayerKind>();

/**
 * Fetches and decodes a burger's layers, so that they can move at once.
 * `now`: a visitor is waiting for them, so they go before anything else.
 */
export function loadLayers(layers: BurgerLayer[], now = false): Promise<unknown> {
  const pending = layers.map(({ kind }) => {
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
