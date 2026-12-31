import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";

type Kind = "success" | "error";
type Show = (message: string, kind?: Kind) => void;

const ToastContext = createContext<Show>(() => {});

/** Shows one short message at a time, above the navigation. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ key: number; message: string; kind: Kind } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const show = useCallback<Show>((message, kind = "success") => {
    clearTimeout(timer.current);
    setToast({ key: Date.now(), message, kind });
    timer.current = setTimeout(() => setToast(null), kind === "error" ? 7000 : 2500);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-50 flex justify-center lg:bottom-8"
      >
        {toast && (
          <div
            key={toast.key}
            className={`toast flex max-w-md items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-lift ${
              toast.kind === "error" ? "bg-brand-dark" : "bg-ink"
            }`}
          >
            {toast.kind === "error" ? (
              <CircleAlert className="h-5 w-5 shrink-0" />
            ) : (
              <CircleCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            )}
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
