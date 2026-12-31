import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, GripVertical, ImageOff, Layers, Plus, Search, X } from "lucide-react";
import type { MenuItem } from "../types";
import { useMenu } from "../menu";
import { smallPhoto } from "../lib/photo";
import { searchable, toPersianDigits } from "../lib/text";
import { Card, EmptyState, IconButton, Notice, Switch } from "../components/ui";
import { SortableList, SortableRow } from "../components/Sortable";
import { useToast } from "../components/toast";

/** The items of the menu, by category, in the order of the website. */
export default function MenuPage() {
  const { items, categories, itemsOf, loading, error, reload } = useMenu();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const active = params.get("cat") ?? "";

  const sections = useMemo(() => {
    const known = new Set(categories.map((c) => c.slug));
    const orphans = items.filter((i) => !known.has(i.category));
    return [
      ...categories.map((c) => ({ slug: c.slug, title: c.title, hidden: !c.is_active, items: itemsOf(c.slug) })),
      ...(orphans.length > 0 ? [{ slug: "", title: "بدون دسته", hidden: true, items: orphans }] : []),
    ];
  }, [items, categories, itemsOf]);

  const search = searchable(query);
  const found = search ? items.filter((i) => searchable(`${i.name} ${i.description}`).includes(search)) : [];
  const shown = active ? sections.filter((s) => s.slug === active) : sections;
  const select = (slug: string) => setParams(slug ? { cat: slug } : {}, { replace: true });

  return (
    <main className="mx-auto max-w-4xl px-4 pb-32 lg:px-8 lg:pb-16">
      <div className="hidden items-end justify-between pb-5 pt-10 lg:flex">
        <div>
          <h1 className="font-display text-4xl leading-tight">منو</h1>
          <p className="mt-1 text-sm text-muted">
            {toPersianDigits(items.length)} آیتم در {toPersianDigits(categories.length)} دسته
          </p>
        </div>
        <Link
          to={`/items/new${active ? `?cat=${active}` : ""}`}
          className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-brand transition-colors hover:bg-brand-dark"
        >
          <Plus className="h-5 w-5" />
          آیتم جدید
        </Link>
      </div>

      <div className="sticky top-0 z-20 -mx-4 space-y-3 border-b border-line bg-white px-4 py-3 lg:mx-0 lg:border-0 lg:bg-canvas lg:px-0">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در منو"
            aria-label="جستجو در منو"
            className="h-11 w-full rounded-xl border border-line bg-canvas pe-11 ps-11 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 lg:bg-white [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <IconButton label="پاک کردن جستجو" onClick={() => setQuery("")} className="absolute end-0 top-0">
              <X className="h-5 w-5" />
            </IconButton>
          )}
        </div>
        {!search && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            <Chip active={!active} onClick={() => select("")} label="همه" count={items.length} />
            {sections.map((s) =>
              s.slug ? (
                <Chip
                  key={s.slug}
                  active={active === s.slug}
                  onClick={() => select(s.slug)}
                  label={s.title}
                  count={s.items.length}
                />
              ) : null,
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4">
          <Notice>
            {error}{" "}
            <button type="button" onClick={reload} className="font-bold underline">
              تلاش دوباره
            </button>
          </Notice>
        </div>
      )}

      {loading ? (
        <Skeleton />
      ) : search ? (
        <section className="mt-5">
          {found.length === 0 ? (
            <EmptyState>چیزی با «{query}» پیدا نشد.</EmptyState>
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {found.map((item) => (
                  <li key={item.id}>
                    <Row item={item} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      ) : categories.length === 0 && !error ? (
        <div className="mt-5">
          <EmptyState>
            هنوز دسته‌ای وجود ندارد. اول در{" "}
            <Link to="/categories" className="font-bold text-brand underline">
              دسته‌ها
            </Link>{" "}
            یک دسته بسازید.
          </EmptyState>
        </div>
      ) : (
        <>
          <p className="mt-4 flex items-center gap-1.5 text-xs leading-6 text-muted">
            <GripVertical className="h-4 w-4 shrink-0" />
            این دستگیره را بکشید تا ترتیب نمایش در سایت عوض شود.
          </p>
          {shown.map((s) => (
            <Section key={s.slug} {...s} />
          ))}
        </>
      )}
    </main>
  );
}

function Section({ slug, title, hidden, items }: { slug: string; title: string; hidden: boolean; items: MenuItem[] }) {
  const { reorderItems } = useMenu();
  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center gap-2 ps-1">
        <h2 className="font-display text-2xl leading-tight">{title}</h2>
        <span className="text-xs font-medium text-muted">{toPersianDigits(items.length)} آیتم</span>
        {hidden && <Tag>در سایت نیست</Tag>}
        {slug && (
          <Link
            to={`/items/new?cat=${slug}`}
            className="ms-auto inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-brand hover:bg-brand-soft"
          >
            <Plus className="h-4 w-4" />
            افزودن
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
          این دسته خالی است و در سایت دیده نمی‌شود.
        </div>
      ) : (
        <Card>
          <SortableList ids={items.map((i) => i.id)} onReorder={(ids) => reorderItems(slug, ids)}>
            <ul className="divide-y divide-line">
              {items.map((item, i) => (
                // Items without a category have no order of their own.
                <SortableRow key={item.id} id={item.id} label={item.name} disabled={!slug || items.length < 2}>
                  {(handle) => <Row item={item} handle={handle} place={i + 1} />}
                </SortableRow>
              ))}
            </ul>
          </SortableList>
        </Card>
      )}
    </section>
  );
}

function Row({ item, handle, place }: { item: MenuItem; handle?: ReactNode; place?: number }) {
  const { updateItem } = useMenu();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function setActive(is_active: boolean) {
    setBusy(true);
    try {
      await updateItem(item.id, { is_active });
      toast(is_active ? `«${item.name}» در سایت نمایش داده می‌شود` : `«${item.name}» از سایت پنهان شد`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "ذخیره نشد", "error");
    } finally {
      setBusy(false);
    }
  }

  const layers = item.layers?.length ?? 0;
  return (
    <div className="flex items-center gap-1 px-1.5 py-2 sm:gap-2 sm:px-3">
      {handle}
      {place !== undefined && (
        <span className="w-5 shrink-0 text-center text-xs font-bold text-muted">{toPersianDigits(place)}</span>
      )}
      <Link
        to={`/items/${item.id}`}
        aria-label={`ویرایش ${item.name}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1"
      >
        <span
          className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-canvas text-muted/50 ${item.is_active ? "" : "opacity-50 grayscale"}`}
        >
          {item.image_url ? (
            <img src={smallPhoto(item.image_url)} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <ImageOff className="h-5 w-5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`line-clamp-2 text-[15px] font-bold leading-6 transition-colors group-hover:text-brand ${item.is_active ? "" : "text-muted"}`}
          >
            {item.name}
          </span>
          {(layers > 0 || !item.is_active) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {layers > 0 && (
                <Tag>
                  <Layers className="h-3 w-3" />
                  {toPersianDigits(layers)} لایه
                </Tag>
              )}
              {!item.is_active && <Tag>پنهان</Tag>}
            </span>
          )}
        </span>
      </Link>
      <PriceButton item={item} />
      <Switch
        checked={item.is_active}
        disabled={busy}
        onChange={setActive}
        label={`نمایش ${item.name} در سایت`}
      />
      <Link to={`/items/${item.id}`} tabIndex={-1} aria-hidden="true" className="hidden text-muted sm:block">
        <ChevronLeft className="h-5 w-5" />
      </Link>
    </div>
  );
}

/** The price; a tap edits it in place. Enter or leaving the field saves, Esc cancels. */
function PriceButton({ item }: { item: MenuItem }) {
  const { updateItem } = useMenu();
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const current = toPersianDigits(item.price);

  async function save() {
    if (draft === null || saving) return;
    const price = toPersianDigits(draft.trim());
    if (!price || price === current) return setDraft(null);
    setSaving(true);
    try {
      await updateItem(item.id, { price });
      toast(`قیمت «${item.name}» شد ${price} تومان`);
      setDraft(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "قیمت ذخیره نشد", "error");
    } finally {
      setSaving(false);
    }
  }

  if (draft === null) {
    return (
      <button
        type="button"
        onClick={() => setDraft(current)}
        title="تغییر قیمت"
        aria-label={`تغییر قیمت ${item.name}: ${current} تومان`}
        className="h-11 shrink-0 rounded-xl px-2 text-center transition-colors hover:bg-brand-soft hover:text-brand"
      >
        <span className="block text-base font-extrabold leading-5">{current}</span>
        <span className="block text-[10px] leading-3 text-muted">تومان</span>
      </button>
    );
  }
  return (
    <input
      autoFocus
      value={draft}
      disabled={saving}
      inputMode="numeric"
      enterKeyHint="done"
      maxLength={40}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setDraft(null);
      }}
      aria-label={`قیمت ${item.name}`}
      className="h-11 w-20 shrink-0 rounded-xl border border-brand bg-white px-2 text-center text-base font-bold outline-none ring-2 ring-brand/15"
    />
  );
}

function Chip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
        active ? "border-brand bg-brand text-white" : "border-line bg-white text-muted hover:border-brand/40 hover:text-brand"
      }`}
    >
      {label}
      <span className={`text-xs ${active ? "text-white/80" : "text-muted/70"}`}>{toPersianDigits(count)}</span>
    </button>
  );
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2 py-0.5 text-[11px] font-medium text-muted">
      {children}
    </span>
  );
}

function Skeleton() {
  return (
    <div aria-label="در حال بارگذاری" className="mt-5 animate-pulse space-y-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-[4.5rem] rounded-3xl bg-black/5" />
      ))}
    </div>
  );
}
