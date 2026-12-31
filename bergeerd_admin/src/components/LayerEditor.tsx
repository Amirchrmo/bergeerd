import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, Layers, Plus, Trash2 } from "lucide-react";
import type { MenuItem } from "../types";
import {
  LAYER_GROUPS,
  MAX_LAYERS,
  knownLayers,
  layerName,
  layerSrc,
  newLayer,
  placeFor,
  type BurgerLayer,
  type LayerKind,
} from "../lib/layers";
import { smallPhoto } from "../lib/photo";
import { toPersianDigits } from "../lib/text";
import BurgerPreview from "./BurgerPreview";
import { SortableList, SortableRow } from "./Sortable";
import { Button, IconButton, Sheet } from "./ui";

/** A layer in the editor; the id lets the same picture be used twice. */
export interface LayerRow extends BurgerLayer {
  id: string;
}

let lastId = 0;
export const toRows = (layers: MenuItem["layers"]): LayerRow[] =>
  knownLayers(layers).map(({ kind, label }) => ({ kind, label, id: `layer-${++lastId}` }));

/** Chooses, orders and names the layers of an item's animation. */
export default function LayerEditor({
  rows,
  onChange,
  photo,
  others,
  error,
}: {
  rows: LayerRow[];
  onChange: (rows: LayerRow[]) => void;
  photo?: string;
  /** Items whose layers can be copied. */
  others: MenuItem[];
  error?: string;
}) {
  const [picking, setPicking] = useState(false);
  const [copying, setCopying] = useState(false);
  const full = rows.length >= MAX_LAYERS;

  function add(...kinds: LayerKind[]) {
    const next = [...rows];
    for (const kind of kinds) {
      if (next.length < MAX_LAYERS) next.splice(placeFor(kind, next), 0, ...toRows([newLayer(kind)]));
    }
    onChange(next);
  }
  /** Takes away the lowest layer of this kind. */
  function removeKind(kind: LayerKind) {
    const at = rows.map((r) => r.kind).lastIndexOf(kind);
    onChange(rows.filter((_, i) => i !== at));
  }
  const setLabel = (id: string, label: string) => onChange(rows.map((r) => (r.id === id ? { ...r, label } : r)));

  return (
    <div>
      {rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-canvas px-5 py-8 text-center">
          <Layers className="mx-auto h-9 w-9 text-brand" strokeWidth={1.6} />
          <p className="mt-3 font-bold">این آیتم لایه ندارد</p>
          <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-muted">
            کارتش در سایت فقط عکس است. اگر لایه اضافه کنید، با زدن روی عکس از هم باز می‌شود.
          </p>
          <div className="mx-auto mt-5 flex max-w-xs flex-col gap-2">
            <Button onClick={() => add("bunTop", "bunBottom")}>شروع با نان برگر</Button>
            <Button variant="secondary" onClick={() => add("ciabattaTop", "ciabattaBottom")}>
              شروع با نان چاپاتا
            </Button>
            {others.length > 0 && (
              <Button variant="secondary" onClick={() => setCopying(true)}>
                <Copy className="h-4 w-4" />
                کپی از یک آیتم دیگر
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <BurgerPreview layers={rows} photo={photo} />

          <div className="mb-1 mt-4 flex items-center justify-between">
            <span className="flex items-center gap-1 text-xs font-semibold text-muted">
              <ArrowUp className="h-3.5 w-3.5" />
              بالای برگر
            </span>
            <span className={`text-xs font-semibold ${full ? "text-brand" : "text-muted"}`}>
              {toPersianDigits(rows.length)} از {toPersianDigits(MAX_LAYERS)} لایه
            </span>
          </div>
          <div className="rounded-2xl border border-line bg-white">
            <SortableList
              ids={rows.map((r) => r.id)}
              onReorder={(ids) => onChange(ids.map((id) => rows.find((r) => r.id === id)!))}
            >
              <ul className="divide-y divide-line">
                {rows.map((row) => (
                  <SortableRow key={row.id} id={row.id} label={layerName(row.kind)}>
                    {(handle) => (
                      <div className="flex items-center gap-1.5 py-1.5 pe-1 ps-1">
                        {handle}
                        <LayerPicture kind={row.kind} className="h-11 w-14 shrink-0" />
                        <input
                          value={row.label}
                          onChange={(e) => setLabel(row.id, e.target.value)}
                          maxLength={40}
                          placeholder="بدون نوشته"
                          aria-label={`نوشتهٔ کنار ${layerName(row.kind)}`}
                          className="h-11 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-base font-medium outline-none transition placeholder:text-sm placeholder:font-normal placeholder:text-muted/60 hover:border-line focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
                        />
                        <IconButton
                          label={`حذف ${layerName(row.kind)}`}
                          onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
                          className="hover:!bg-brand-soft hover:!text-brand"
                        >
                          <Trash2 className="h-[18px] w-[18px]" />
                        </IconButton>
                      </div>
                    )}
                  </SortableRow>
                ))}
              </ul>
            </SortableList>
          </div>
          <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted">
            <ArrowDown className="h-3.5 w-3.5" />
            پایین برگر
          </span>

          <Button variant="secondary" className="mt-3 w-full border-dashed !border-brand/40 text-brand" onClick={() => setPicking(true)}>
            <Plus className="h-5 w-5" />
            افزودن لایه
          </Button>
          <p className="mt-3 text-xs leading-6 text-muted">
            نوشتهٔ هر لایه کنار آن در سایت دیده می‌شود؛ اگر خالی باشد، فقط خود لایه می‌آید.
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {others.length > 0 && (
              <Button variant="ghost" onClick={() => setCopying(true)}>
                <Copy className="h-4 w-4" />
                کپی از آیتم دیگر
              </Button>
            )}
            <Button variant="ghost" onClick={() => onChange([])}>
              <Trash2 className="h-4 w-4" />
              حذف همهٔ لایه‌ها
            </Button>
          </div>
        </>
      )}
      {error && <p className="mt-2 text-xs font-medium text-brand">{error}</p>}

      {picking && (
        <Sheet
          title="افزودن لایه"
          className="sm:max-w-2xl"
          onClose={() => setPicking(false)}
          footer={
            <Button className="w-full" onClick={() => setPicking(false)}>
              تمام ({toPersianDigits(rows.length)} لایه)
            </Button>
          }
        >
          {full && (
            <p role="status" className="mb-4 rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">
              بیشتر از {toPersianDigits(MAX_LAYERS)} لایه در کارت جا نمی‌شود.
            </p>
          )}
          <div className="space-y-6">
            {LAYER_GROUPS.map((group) => (
              <section key={group.title}>
                <h3 className="mb-2 text-sm font-bold">{group.title}</h3>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {group.kinds.map((kind) => {
                    const count = rows.filter((r) => r.kind === kind).length;
                    return (
                      <div key={kind} className="relative">
                        <button
                          type="button"
                          disabled={full}
                          onClick={() => add(kind)}
                          className={`flex h-full w-full flex-col items-center gap-1 rounded-2xl border p-2 transition-colors disabled:opacity-50 ${
                            count ? "border-brand bg-brand-soft" : "border-line bg-white hover:border-brand/40"
                          }`}
                        >
                          <LayerPicture kind={kind} className="h-14 w-full" />
                          <span className="text-center text-xs font-semibold leading-5">{layerName(kind)}</span>
                        </button>
                        {count > 0 && (
                          <button
                            type="button"
                            onClick={() => removeKind(kind)}
                            aria-label={`برداشتن یک ${layerName(kind)}`}
                            title="برداشتن"
                            className="absolute -end-1 -top-2 flex h-8 min-w-8 items-center justify-center gap-1 rounded-full border-2 border-white bg-brand px-2 text-xs font-bold text-white"
                          >
                            {count > 1 && toPersianDigits(count)}
                            <span aria-hidden="true">✕</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </Sheet>
      )}

      {copying && (
        <Sheet title="کپی لایه‌ها از…" onClose={() => setCopying(false)}>
          {rows.length > 0 && (
            <p className="mb-3 text-sm leading-6 text-muted">لایه‌های فعلی این آیتم با لایه‌های انتخابی جایگزین می‌شوند.</p>
          )}
          <ul className="space-y-2">
            {others.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(toRows(item.layers));
                    setCopying(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-line p-2 text-start transition-colors hover:border-brand/40"
                >
                  <img src={smallPhoto(item.image_url)} alt="" className="h-12 w-12 rounded-xl bg-canvas object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{item.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {knownLayers(item.layers)
                        .map((l) => l.label)
                        .filter(Boolean)
                        .join("، ")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}

function LayerPicture({ kind, className }: { kind: LayerKind; className: string }) {
  return <img src={layerSrc(kind)} alt="" loading="lazy" draggable={false} className={`object-contain ${className}`} />;
}
