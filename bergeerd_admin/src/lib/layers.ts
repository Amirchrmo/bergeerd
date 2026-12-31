/**
 * The animation layers an item can have. The pictures and the way they stack
 * are the website's own, so the preview shows what visitors will see.
 */
import {
  LAYERS,
  type BurgerLayer,
  type LayerKind,
} from "../../../bergeerd_menu/src/themes/ember/components/burger/layers";

export {
  LAYERS,
  VB_W,
  VIEW_H,
  knownLayers,
  layout,
  type BurgerLayer,
  type LayerKind,
} from "../../../bergeerd_menu/src/themes/ember/components/burger/layers";

/** As many as fit in the card; the API has the same limit. */
export const MAX_LAYERS = 14;

const GROUPS = ["نان", "گوشت و مرغ", "پنیر", "سبزیجات و مخلفات", "سس"] as const;

/** Name and group of every layer; the build fails if one is missing here. */
const CATALOG: Record<LayerKind, { name: string; group: (typeof GROUPS)[number] }> = {
  bunTop: { name: "نان کره‌ای (بالا)", group: "نان" },
  bunBottom: { name: "نان کره‌ای (پایین)", group: "نان" },
  ciabattaTop: { name: "نان چاپاتا (بالا)", group: "نان" },
  ciabattaBottom: { name: "نان چاپاتا (پایین)", group: "نان" },
  patty: { name: "گوشت", group: "گوشت و مرغ" },
  chicken: { name: "فیله مرغ", group: "گوشت و مرغ" },
  bacon: { name: "بیکن", group: "گوشت و مرغ" },
  cheddar: { name: "پنیر چدار", group: "پنیر" },
  smokedCheese: { name: "پنیر دودی", group: "پنیر" },
  whiteCheese: { name: "پنیر لیقوان", group: "پنیر" },
  halloumi: { name: "پنیر هالومی", group: "پنیر" },
  lettuce: { name: "کاهو", group: "سبزیجات و مخلفات" },
  tomato: { name: "گوجه", group: "سبزیجات و مخلفات" },
  onion: { name: "پیاز", group: "سبزیجات و مخلفات" },
  caramelOnion: { name: "پیاز کاراملی", group: "سبزیجات و مخلفات" },
  pickledOnion: { name: "پیکل پیاز", group: "سبزیجات و مخلفات" },
  scallion: { name: "پیازچه", group: "سبزیجات و مخلفات" },
  pickles: { name: "خیارشور", group: "سبزیجات و مخلفات" },
  cucumber: { name: "خیار", group: "سبزیجات و مخلفات" },
  jalapeno: { name: "هالوپینو", group: "سبزیجات و مخلفات" },
  paprika: { name: "پاپریکا", group: "سبزیجات و مخلفات" },
  mushroom: { name: "قارچ", group: "سبزیجات و مخلفات" },
  basil: { name: "ریحان", group: "سبزیجات و مخلفات" },
  arugula: { name: "روکولا", group: "سبزیجات و مخلفات" },
  sauceBurger: { name: "سس برگرد", group: "سس" },
  sauceGarlic: { name: "سس سیر", group: "سس" },
  sauceMango: { name: "سس انبه و چیلی", group: "سس" },
  sauceHoneyMustard: { name: "سس خردل عسل", group: "سس" },
  sauce: { name: "سس قرمز / دودی", group: "سس" },
};

export const LAYER_GROUPS = GROUPS.map((title) => ({
  title,
  kinds: (Object.keys(CATALOG) as LayerKind[]).filter((k) => CATALOG[k].group === title),
}));

export const layerName = (kind: LayerKind) => CATALOG[kind].name;

/** Texts on the website that differ from the names in the picker. */
const DEFAULT_LABELS: Partial<Record<LayerKind, string>> = {
  bunTop: "نان کره‌ای",
  ciabattaTop: "نان چاپاتا",
  bunBottom: "", // the top one already says it
  ciabattaBottom: "",
  sauce: "سس",
};

export const newLayer = (kind: LayerKind): BurgerLayer => ({
  kind,
  label: DEFAULT_LABELS[kind] ?? layerName(kind),
});

/**
 * Where a layer goes when it is added: a top bread on top, a bottom bread
 * below, and anything else just above the bottom bread, if there is one.
 */
export function placeFor(kind: LayerKind, layers: { kind: LayerKind }[]): number {
  if (kind.endsWith("Top")) return 0;
  const last = layers[layers.length - 1];
  return last?.kind.endsWith("Bottom") && !kind.endsWith("Bottom") ? layers.length - 1 : layers.length;
}

/** Address of its picture. */
export const layerSrc = (kind: LayerKind) => LAYERS[kind].src;
