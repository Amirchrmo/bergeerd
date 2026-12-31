import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as api from "./api";
import type { Category, CategoryInput, MenuItem, MenuItemInput } from "./types";
import { useToast } from "./components/toast";

interface MenuValue {
  /** The first answer is still on its way. */
  loading: boolean;
  error: string;
  /** In the order of the website. */
  categories: Category[];
  items: MenuItem[];
  itemsOf: (slug: string) => MenuItem[];
  reload: () => Promise<void>;
  createItem: (input: MenuItemInput) => Promise<void>;
  updateItem: (id: string, input: MenuItemInput) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  /** Shown at once, saved in the background; undone with a message if that fails. */
  reorderItems: (category: string, ids: string[]) => void;
  createCategory: (input: CategoryInput) => Promise<void>;
  updateCategory: (id: string, input: CategoryInput) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  reorderCategories: (ids: string[]) => void;
}

const MenuContext = createContext<MenuValue | undefined>(undefined);

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;

/** Gives the listed records the numbers 1, 2, 3… */
function renumber<T extends { id: string; order: number }>(list: T[], ids: string[]): T[] {
  const place = new Map(ids.map((id, i) => [id, i + 1]));
  return list.map((x) => (place.has(x.id) ? { ...x, order: place.get(x.id)! } : x)).sort(byOrder);
}

/** The whole menu, loaded once for all pages, and everything that changes it. */
export function MenuProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Reorders are saved one after another; the answer to an older one, or a
  // reload that started before it, must not undo what is on the screen.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const version = useRef(0);

  const reload = useCallback(async () => {
    const started = version.current;
    try {
      const [cats, list] = await Promise.all([api.listCategories(), api.listMenuItems()]);
      if (version.current === started) {
        setCategories(cats);
        setItems(list);
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در بارگذاری");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    // A phone keeps the panel open for days: catch up when it is looked at again.
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const value = useMemo<MenuValue>(() => {
    const saveOrder = <T,>(save: () => Promise<T>, apply: (saved: T) => void) => {
      const mine = ++version.current;
      queue.current = queue.current.then(async () => {
        try {
          const saved = await save();
          if (version.current === mine) {
            apply(saved);
            toast("ترتیب جدید ذخیره شد");
          }
        } catch (err) {
          toast(`ترتیب ذخیره نشد. ${err instanceof Error ? err.message : ""}`, "error");
          if (version.current === mine) await reload();
        }
      });
    };
    // Every other change waits for the reorders, then shows the server's menu.
    const change =
      <A extends unknown[]>(run: (...args: A) => Promise<unknown>) =>
      async (...args: A) => {
        await queue.current;
        await run(...args);
        version.current++;
        await reload();
      };

    return {
      loading,
      error,
      items,
      categories,
      itemsOf: (slug) => items.filter((i) => i.category === slug),
      reload,
      createItem: change(api.createMenuItem),
      updateItem: change(api.updateMenuItem),
      deleteItem: change(api.deleteMenuItem),
      reorderItems: (category, ids) => {
        setItems((list) => renumber(list, ids));
        saveOrder(() => api.reorderMenuItems(category, ids), setItems);
      },
      createCategory: change(api.createCategory),
      updateCategory: change(api.updateCategory),
      deleteCategory: change(api.deleteCategory),
      reorderCategories: (ids) => {
        setCategories((list) => renumber(list, ids));
        saveOrder(() => api.reorderCategories(ids), setCategories);
      },
    };
  }, [items, categories, loading, error, reload, toast]);

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

export function useMenu(): MenuValue {
  const ctx = useContext(MenuContext);
  if (!ctx) throw new Error("useMenu must be used within a MenuProvider");
  return ctx;
}
