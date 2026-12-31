import { useMemo, useState, type CSSProperties } from "react";
import { Layers } from "lucide-react";
import { VB_W, VIEW_H, layout, type BurgerLayer } from "../lib/layers";
import { smallPhoto } from "../lib/photo";

/**
 * The item's card as on the website, open by default: the photo steps back and
 * the layers float apart. A tap closes and opens it, as it does for visitors.
 */
export default function BurgerPreview({ layers, photo }: { layers: BurgerLayer[]; photo?: string }) {
  const [open, setOpen] = useState(true);
  const placed = useMemo(() => layout(layers), [layers]);
  const n = placed.length;

  return (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      aria-label={open ? "بستن پیش‌نمایش" : "باز کردن پیش‌نمایش"}
      className="relative block aspect-square w-full overflow-hidden rounded-3xl bg-black"
    >
      {photo && <img src={smallPhoto(photo)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <span
        className={`absolute inset-0 bg-[radial-gradient(60%_55%_at_34%_52%,rgb(151_33_13/0.55),transparent_70%),linear-gradient(rgb(13_9_7/0.82),rgb(13_9_7/0.9))] transition-opacity duration-300 ${open || !photo ? "" : "opacity-0 delay-500"}`}
      />
      <span
        // On the page's left on purpose, like the website: the names are on its right.
        className={`absolute inset-y-[4%] left-[3%] transition-opacity duration-300 ${open ? "is-open" : photo ? "opacity-0 delay-500" : ""}`}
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
                className="preview-layer absolute left-0 w-full max-w-none"
                style={
                  {
                    top: `${((stacked - layer.top) / VIEW_H) * 100}%`,
                    height: `${(height / VIEW_H) * 100}%`,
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
          label.trim() ? (
            <span
              key={i}
              dir="ltr"
              className="preview-label absolute left-[88%] flex items-center gap-1.5 whitespace-nowrap"
              style={{ top: `${(labelY / VIEW_H) * 100}%`, "--from-top": i } as CSSProperties}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 ring-[3px] ring-amber-400/25" />
              <span className="h-px w-3 bg-amber-400/60" />
              <span
                dir="rtl"
                className="rounded-full border border-white/10 bg-black/55 px-2.5 py-1 text-[11px] font-medium leading-none text-white"
              >
                {label}
              </span>
            </span>
          ) : null,
        )}
      </span>
      <span className="absolute bottom-3 right-3 flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white">
        <Layers className="h-3.5 w-3.5" />
        {open ? "بزنید تا جمع شود" : "بزنید تا باز شود"}
      </span>
    </button>
  );
}
