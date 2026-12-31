import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { LoaderCircle, X } from "lucide-react";

const VARIANTS = {
  primary: "bg-brand text-white shadow-brand hover:bg-brand-dark",
  secondary: "border border-line bg-white text-ink hover:border-brand/40 hover:text-brand",
  danger: "bg-brand-soft text-brand hover:bg-brand hover:text-white",
  ghost: "text-muted hover:bg-black/5 hover:text-ink",
};

export function Button({
  variant = "primary",
  busy,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

/** Square button with only an icon; `label` is what screen readers say. */
export function IconButton({
  label,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-black/5 hover:text-ink disabled:opacity-40 ${className}`}
    />
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid h-11 w-12 shrink-0 place-items-center rounded-xl disabled:opacity-60"
    >
      <span
        className={`flex h-6 w-10 rounded-full p-0.5 transition-colors ${checked ? "bg-emerald-600" : "bg-black/20"}`}
      >
        <span
          className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "-translate-x-4" : ""}`}
        />
      </span>
    </button>
  );
}

/** Labelled form field with an optional hint and error. */
export function Field({
  label,
  error,
  required,
  hint,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">
        {label}
        {required && <span className="text-brand"> *</span>}
      </span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-xs font-medium text-brand">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-xs leading-5 text-muted">{hint}</span>
      )}
    </label>
  );
}

/** 16 px text: with less, iPhones zoom in on a field that is tapped. */
export function inputCls(error?: string): string {
  return `w-full rounded-xl border bg-white px-3.5 py-2.5 text-base outline-none transition placeholder:text-muted/50 focus:border-brand focus:ring-2 focus:ring-brand/15 ${
    error ? "border-brand" : "border-line"
  }`;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-line bg-white shadow-card ${className}`}>{children}</section>;
}

/** Bottom sheet on phones, dialog on larger screens. Esc and a tap outside close it. */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  className = "sm:max-w-md",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`sheet ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <header className="flex items-center justify-between gap-3 border-b border-line py-2 pe-2 ps-5">
        <h2 className="truncate text-base font-bold">{title}</h2>
        <IconButton label="بستن" onClick={onClose}>
          <X className="h-5 w-5" />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
      {footer && (
        <footer className="flex gap-2 border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {footer}
        </footer>
      )}
    </dialog>
  );
}

export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  cancelLabel = "انصراف",
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button className="flex-1" busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button className="flex-1" variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-7 text-muted">{message}</p>
    </Sheet>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-brand/20 bg-brand-soft px-4 py-3 text-sm leading-6 text-brand-dark">
      {children}
    </div>
  );
}

/** Message in place of a list that is empty. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-white px-6 py-14 text-center text-sm leading-7 text-muted">
      {children}
    </div>
  );
}
