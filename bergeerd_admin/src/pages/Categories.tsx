import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import type { Category, CategoryInput } from "../types";
import { useMenu } from "../menu";
import { useSubmit } from "../hooks/useSubmit";
import { toPersianDigits } from "../lib/text";
import { useToast } from "../components/toast";
import { SortableList, SortableRow } from "../components/Sortable";
import { Button, Card, ConfirmSheet, EmptyState, Field, IconButton, Notice, Sheet, Switch, inputCls } from "../components/ui";

/** The sections of the menu, in the order of the website. */
export default function Categories() {
  const { categories, itemsOf, loading, error, updateCategory, deleteCategory, reorderCategories } = useMenu();
  const toast = useToast();
  /** null: closed; "new": a new category. */
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState("");

  async function setActive(cat: Category, is_active: boolean) {
    setBusy(cat.id);
    try {
      await updateCategory(cat.id, { is_active });
      toast(is_active ? `«${cat.title}» در سایت نمایش داده می‌شود` : `«${cat.title}» از سایت پنهان شد`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "ذخیره نشد", "error");
    } finally {
      setBusy("");
    }
  }

  const remove = useSubmit(async (cat: Category) => {
    await deleteCategory(cat.id);
    toast(`«${cat.title}» حذف شد`);
    setDeleting(null);
  });

  return (
    <main className="mx-auto max-w-3xl px-4 pb-32 pt-5 lg:px-8 lg:pb-16 lg:pt-10">
      <div className="mb-4 flex items-end justify-between gap-3">
        <h1 className="font-display text-3xl leading-tight lg:text-4xl">دسته‌ها</h1>
        <Button onClick={() => setEditing("new")}>
          <Plus className="h-5 w-5" />
          دستهٔ جدید
        </Button>
      </div>
      {error && <Notice>{error}</Notice>}
      {categories.length === 0 ? (
        !loading && !error && <EmptyState>هنوز دسته‌ای وجود ندارد. روی «دستهٔ جدید» بزنید.</EmptyState>
      ) : (
        <>
          <p className="mb-3 flex items-center gap-1.5 text-xs leading-6 text-muted">
            <GripVertical className="h-4 w-4 shrink-0" />
            این دستگیره را بکشید تا ترتیب بخش‌ها در سایت عوض شود.
          </p>
          <Card>
            <SortableList ids={categories.map((c) => c.id)} onReorder={reorderCategories}>
              <ul className="divide-y divide-line">
                {categories.map((cat, i) => (
                  <SortableRow key={cat.id} id={cat.id} label={cat.title}>
                    {(handle) => (
                      <div className="flex items-center gap-1 px-1.5 py-2.5 sm:gap-2 sm:px-3">
                        {handle}
                        <span className="w-5 shrink-0 text-center text-xs font-bold text-muted">
                          {toPersianDigits(i + 1)}
                        </span>
                        <Link
                          to={`/?cat=${cat.slug}`}
                          className={`min-w-0 flex-1 rounded-xl px-2 py-1 hover:text-brand ${cat.is_active ? "" : "text-muted"}`}
                        >
                          <span className="block truncate text-[15px] font-bold leading-6">{cat.title}</span>
                          <span className="block text-xs text-muted">
                            {toPersianDigits(itemsOf(cat.slug).length)} آیتم{!cat.is_active && "، پنهان"}
                          </span>
                        </Link>
                        <Switch
                          checked={cat.is_active}
                          disabled={busy === cat.id}
                          onChange={(v) => setActive(cat, v)}
                          label={`نمایش ${cat.title} در سایت`}
                        />
                        <IconButton label={`ویرایش ${cat.title}`} onClick={() => setEditing(cat)}>
                          <Pencil className="h-[18px] w-[18px]" />
                        </IconButton>
                      </div>
                    )}
                  </SortableRow>
                ))}
              </ul>
            </SortableList>
          </Card>
        </>
      )}

      {editing && (
        <CategorySheet
          category={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={(cat) => {
            setEditing(null);
            setDeleting(cat);
          }}
        />
      )}
      {deleting && (
        <ConfirmSheet
          title="حذف دسته"
          message={
            remove.error ||
            (itemsOf(deleting.slug).length > 0
              ? `«${deleting.title}» حذف شود؟ ${toPersianDigits(itemsOf(deleting.slug).length)} آیتم آن حذف نمی‌شوند، ولی تا وقتی دستهٔ دیگری برایشان انتخاب نکنید در سایت دیده نمی‌شوند.`
              : `«${deleting.title}» حذف شود؟`)
          }
          confirmLabel="حذف"
          busy={remove.saving}
          onConfirm={() => remove.submit(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </main>
  );
}

function CategorySheet({
  category,
  onClose,
  onDelete,
}: {
  category: Category | null;
  onClose: () => void;
  onDelete: (category: Category) => void;
}) {
  const { categories, createCategory, updateCategory } = useMenu();
  const toast = useToast();
  const [title, setTitle] = useState(category?.title ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const { saving, fieldErrors, setFieldErrors, error, submit } = useSubmit(async (input: CategoryInput) => {
    if (category) await updateCategory(category.id, input);
    else await createCategory(input);
    toast(category ? `«${input.title}» ذخیره شد` : `«${input.title}» ساخته شد`);
    onClose();
  });

  function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setFieldErrors({ title: "عنوان دسته را بنویسید." });
    submit({ title: title.trim(), slug: slug.trim() || freeSlug(categories) });
  }

  return (
    <Sheet
      title={category ? "ویرایش دسته" : "دستهٔ جدید"}
      onClose={onClose}
      footer={
        <>
          <Button type="submit" form="category" busy={saving} className="flex-1">
            {category ? "ذخیره" : "ساختن دسته"}
          </Button>
          {category && (
            <Button variant="danger" onClick={() => onDelete(category)}>
              <Trash2 className="h-4 w-4" />
              حذف
            </Button>
          )}
        </>
      }
    >
      <form id="category" onSubmit={save} noValidate className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <Field label="عنوان" error={fieldErrors.title} required hint="تیتر این بخش در سایت">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="مثلاً پیش‌غذاها"
            className={inputCls(fieldErrors.title)}
          />
        </Field>
        <Field
          label="شناسهٔ انگلیسی"
          error={fieldErrors.slug}
          hint={category ? undefined : "لازم نیست پر کنید؛ خودکار ساخته می‌شود."}
        >
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            dir="ltr"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={60}
            placeholder="starters"
            className={inputCls(fieldErrors.slug)}
          />
        </Field>
        {category && slug.trim() !== category.slug && (
          <Notice>
            آیتم‌های این دسته با شناسهٔ «{category.slug}» ثبت شده‌اند. اگر شناسه را عوض کنید، باید دستهٔ آن‌ها را دوباره
            انتخاب کنید.
          </Notice>
        )}
      </form>
    </Sheet>
  );
}

/** The first unused identifier of the form "category-7". */
function freeSlug(categories: Category[]): string {
  const used = new Set(categories.map((c) => c.slug));
  let n = categories.length + 1;
  while (used.has(`category-${n}`)) n++;
  return `category-${n}`;
}
