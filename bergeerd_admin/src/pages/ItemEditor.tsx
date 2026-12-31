import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useBlocker, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, Camera, ChevronDown, LoaderCircle, Trash2 } from "lucide-react";
import type { MenuItem, MenuItemInput } from "../types";
import { getToken, uploadImage } from "../api";
import { useMenu } from "../menu";
import { useSubmit } from "../hooks/useSubmit";
import { smallPhoto } from "../lib/photo";
import { toPersianDigits } from "../lib/text";
import LayerEditor, { toRows } from "../components/LayerEditor";
import { useToast } from "../components/toast";
import { Button, Card, ConfirmSheet, EmptyState, Field, IconButton, Notice, Switch, inputCls } from "../components/ui";

/** Page for a new item (/items/new) or an existing one (/items/:id). */
export default function ItemEditor() {
  const { id } = useParams();
  const { items, loading, error } = useMenu();
  const navigate = useNavigate();
  const item = id ? items.find((i) => i.id === id) : null;
  // Later reloads of the menu must not touch what is being edited.
  const opened = useRef<MenuItem | null>();
  if (!loading && opened.current === undefined && item !== undefined) opened.current = item;

  if (opened.current === undefined) {
    return (
      <main className="mx-auto max-w-md px-4 py-20">
        {loading ? (
          <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-brand" />
        ) : (
          <EmptyState>
            {error || "این آیتم پیدا نشد؛ شاید حذف شده باشد."}
            <Button variant="secondary" className="mx-auto mt-4 flex" onClick={() => navigate("/")}>
              بازگشت به منو
            </Button>
          </EmptyState>
        )}
      </main>
    );
  }
  return <Editor key={id ?? "new"} item={opened.current} />;
}

function Editor({ item }: { item: MenuItem | null }) {
  const { categories, itemsOf, createItem, updateItem, deleteItem } = useMenu();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [form, setForm] = useState({
    name: item?.name ?? "",
    description: item?.description ?? "",
    price: toPersianDigits(item?.price ?? ""),
    image_url: item?.image_url ?? "",
    image_alt: item?.image_alt ?? "",
    category: item?.category ?? params.get("cat") ?? "",
    is_active: item?.is_active ?? true,
  });
  const [layers, setLayers] = useState(() => toRows(item?.layers ?? null));
  const input: MenuItemInput = { ...form, layers: layers.map(({ kind, label }) => ({ kind, label })) };
  const [initial] = useState(() => JSON.stringify(input));
  const dirty = JSON.stringify(input) !== initial;

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors(({ [key]: _, ...rest }) => rest);
  }

  /* ---- leaving ---- */
  const done = useRef(false);
  const blocker = useBlocker(() => dirty && !done.current && !!getToken());
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  // Back to where the list was scrolled to, if it was open before.
  const leave = () => (location.key === "default" ? navigate("/", { replace: true }) : navigate(-1));

  /* ---- saving ---- */
  const { saving, fieldErrors, setFieldErrors, error, setError, submit } = useSubmit(async (value: MenuItemInput) => {
    if (item) await updateItem(item.id, value);
    else await createItem(value);
    done.current = true;
    toast(item ? `«${value.name}» ذخیره شد` : `«${value.name}» به منو اضافه شد`);
    leave();
  });

  function save(e: FormEvent) {
    e.preventDefault();
    if (uploading) return;
    const missing: Record<string, string> = {};
    if (!form.name.trim()) missing.name = "نام آیتم را بنویسید.";
    if (!form.price.trim()) missing.price = "قیمت را بنویسید.";
    if (!categories.some((c) => c.slug === form.category)) missing.category = "یک دسته انتخاب کنید.";
    if (Object.keys(missing).length > 0) {
      setFieldErrors(missing);
      setError("ذخیره نشد؛ بخش‌های مشخص‌شده را کامل کنید.");
      document.getElementById(`field-${Object.keys(missing)[0]}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    // The API takes no empty photo address: an item without a photo sends none.
    submit({ ...input, price: toPersianDigits(form.price.trim()), image_url: form.image_url.trim() || undefined });
  }

  const [deleting, setDeleting] = useState(false);
  const remove = useSubmit(async () => {
    await deleteItem(item!.id);
    done.current = true;
    toast(`«${item!.name}» حذف شد`);
    leave();
  });

  /* ---- photo ---- */
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      set("image_url", (await uploadImage(file)).url);
    } catch (err) {
      setError(`عکس آپلود نشد. ${err instanceof Error ? err.message : ""}`);
    } finally {
      setUploading(false);
    }
  }

  const others = categories.flatMap((c) => itemsOf(c.slug)).filter((i) => i.id !== item?.id && i.layers?.length);

  return (
    <form onSubmit={save} noValidate>
      <header className="sticky top-0 z-20 border-b border-line bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-2 lg:px-8">
          <IconButton label="بازگشت" onClick={leave}>
            <ArrowRight className="h-6 w-6" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-bold leading-6">{item ? form.name || item.name : "آیتم جدید"}</h1>
            {dirty && <p className="text-xs leading-4 text-muted">تغییرات ذخیره نشده</p>}
          </div>
          <Button type="submit" busy={saving} disabled={uploading || (!!item && !dirty)} className="hidden px-8 lg:flex">
            {item ? "ذخیره" : "افزودن به منو"}
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-start gap-4 px-4 pb-32 pt-4 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-6 lg:px-8 lg:pb-12 lg:pt-6">
        <div className="space-y-4 lg:space-y-6">
          {error && <Notice>{error}</Notice>}

          <Card className="p-4 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                aria-label={form.image_url ? "تغییر عکس" : "انتخاب عکس"}
                className="group relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-2xl bg-canvas sm:aspect-square sm:w-52"
              >
                {form.image_url ? (
                  <img src={smallPhoto(form.image_url)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-0 rounded-2xl border-2 border-dashed border-line" />
                )}
                <span
                  className={`absolute flex items-center gap-2 rounded-full bg-ink/75 px-4 py-2.5 text-sm font-semibold text-white transition-colors group-hover:bg-brand ${
                    form.image_url ? "bottom-3 start-3" : "start-1/2 top-1/2 -translate-y-1/2 translate-x-1/2"
                  }`}
                >
                  {uploading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
                  {uploading ? "در حال آپلود…" : form.image_url ? "تغییر عکس" : "انتخاب عکس"}
                </span>
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />

              <div className="flex-1 space-y-4">
                <div id="field-name">
                  <Field label="نام" error={fieldErrors.name} required>
                    <input
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      maxLength={120}
                      placeholder="مثلاً کلاسیک برگرد"
                      className={inputCls(fieldErrors.name)}
                    />
                  </Field>
                </div>
                <div id="field-price">
                  <Field label="قیمت (تومان)" error={fieldErrors.price} required hint="همان‌طور که در سایت دیده می‌شود، مثلاً ۷۶۰">
                    <input
                      value={form.price}
                      onChange={(e) => set("price", toPersianDigits(e.target.value))}
                      inputMode="numeric"
                      maxLength={40}
                      placeholder="۷۶۰"
                      className={inputCls(fieldErrors.price)}
                    />
                  </Field>
                </div>
              </div>
            </div>
          </Card>

          <Card className="space-y-5 p-4 sm:p-6">
            <div id="field-category" role="radiogroup" aria-label="دسته">
              <span className="mb-2 block text-sm font-semibold">
                دسته <span className="text-brand">*</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => {
                  const active = form.category === c.slug;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set("category", c.slug)}
                      className={`h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${
                        active ? "border-brand bg-brand text-white" : "border-line text-muted hover:border-brand/40 hover:text-brand"
                      }`}
                    >
                      {c.title}
                    </button>
                  );
                })}
              </div>
              {fieldErrors.category && (
                <p className="mt-1.5 text-xs font-medium text-brand">{fieldErrors.category}</p>
              )}
            </div>

            <Field label="توضیحات" error={fieldErrors.description} hint="مواد تشکیل‌دهنده؛ روی لایه‌های انیمیشن اثری ندارد.">
              <textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                rows={4}
                maxLength={600}
                className={`${inputCls(fieldErrors.description)} leading-7`}
              />
            </Field>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas py-2 pe-2 ps-4">
              <div>
                <p className="text-sm font-semibold">نمایش در سایت</p>
                <p className="text-xs leading-5 text-muted">
                  {form.is_active ? "مشتری‌ها این آیتم را می‌بینند." : "پنهان است؛ هر وقت خواستید روشنش کنید."}
                </p>
              </div>
              <Switch checked={form.is_active} onChange={(v) => set("is_active", v)} label="نمایش در سایت" />
            </div>

            <Details title="تنظیمات بیشتر" open={!!(fieldErrors.image_alt || fieldErrors.image_url)}>
              <Field label="متن جایگزین عکس" error={fieldErrors.image_alt} hint="برای گوگل و افراد کم‌بینا، مثلاً «برگر کلاسیک با کاهو»">
                <input
                  value={form.image_alt}
                  onChange={(e) => set("image_alt", e.target.value)}
                  maxLength={200}
                  className={inputCls(fieldErrors.image_alt)}
                />
              </Field>
              <Field label="آدرس عکس" error={fieldErrors.image_url} hint="با انتخاب عکس، خودکار پر می‌شود.">
                <input
                  value={form.image_url}
                  onChange={(e) => set("image_url", e.target.value)}
                  dir="ltr"
                  maxLength={500}
                  className={inputCls(fieldErrors.image_url)}
                />
              </Field>
            </Details>
          </Card>
        </div>

        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-bold">لایه‌های انیمیشن</h2>
          <p className="mb-4 mt-1 text-xs leading-6 text-muted">
            با زدن روی عکس در سایت، این لایه‌ها به همین ترتیب از هم باز می‌شوند.
          </p>
          <LayerEditor
            rows={layers}
            onChange={setLayers}
            photo={form.image_url}
            others={others}
            error={fieldErrors.layers}
          />
        </Card>

        {item && (
          <Button variant="danger" onClick={() => setDeleting(true)} className="lg:col-start-1 lg:justify-self-start">
            <Trash2 className="h-4 w-4" />
            حذف آیتم
          </Button>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
        <Button type="submit" busy={saving} disabled={uploading || (!!item && !dirty)} className="h-12 w-full text-base">
          {item ? (dirty || saving ? "ذخیرهٔ تغییرات" : "بدون تغییر") : "افزودن به منو"}
        </Button>
      </div>

      {deleting && (
        <ConfirmSheet
          title="حذف آیتم"
          message={remove.error || `«${item!.name}» برای همیشه از منو حذف شود؟ اگر فقط موقتاً ناموجود است، نمایش آن را خاموش کنید.`}
          confirmLabel="حذف"
          busy={remove.saving}
          onConfirm={() => remove.submit(undefined)}
          onCancel={() => setDeleting(false)}
        />
      )}
      {blocker.state === "blocked" && (
        <ConfirmSheet
          title="تغییرات ذخیره نشده"
          message="اگر خارج شوید، تغییراتی که داده‌اید از بین می‌رود."
          confirmLabel="خروج بدون ذخیره"
          cancelLabel="ادامهٔ ویرایش"
          onConfirm={() => blocker.proceed()}
          onCancel={() => blocker.reset()}
        />
      )}
    </form>
  );
}

function Details({ title, open, children }: { title: string; open: boolean; children: ReactNode }) {
  return (
    <details open={open || undefined} className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        {title}
      </summary>
      <div className="space-y-4 pt-2">{children}</div>
    </details>
  );
}
