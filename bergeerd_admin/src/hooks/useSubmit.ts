import { useState } from "react";
import { HttpError } from "../api";

/** The API's field errors, for the person using the panel. */
const MESSAGES: Record<string, string> = {
  "is required": "این بخش لازم است.",
  "must not be empty": "این بخش لازم است.",
  "is too long": "متن بیش از حد طولانی است.",
  "a category with this slug already exists": "دسته‌ای با این شناسه وجود دارد.",
  "must contain only lowercase letters, numbers, and hyphens": "فقط حروف کوچک انگلیسی، عدد و خط تیره.",
  "unknown category; create it first in the Categories page": "این دسته دیگر وجود ندارد.",
  "too many layers": "تعداد لایه‌ها بیش از حد است.",
};

/** Submit state of a form: a saving flag, the API's field errors and a general one. */
export function useSubmit<T>(onSubmit: (value: T) => Promise<void>) {
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  async function submit(value: T) {
    setFieldErrors({});
    setError("");
    setSaving(true);
    try {
      await onSubmit(value);
    } catch (err) {
      const fields = err instanceof HttpError ? err.body?.fields : undefined;
      if (fields) {
        setFieldErrors(Object.fromEntries(Object.entries(fields).map(([k, m]) => [k, MESSAGES[m] ?? m])));
        setError("ذخیره نشد؛ بخش‌های مشخص‌شده را اصلاح کنید.");
      } else {
        setError(err instanceof Error ? err.message : "ذخیره نشد");
      }
    } finally {
      setSaving(false);
    }
  }

  return { saving, fieldErrors, setFieldErrors, error, setError, submit };
}
