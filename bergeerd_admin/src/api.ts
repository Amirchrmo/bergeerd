import type {
  ApiError,
  Category,
  CategoryInput,
  LoginResponse,
  MenuItem,
  MenuItemInput,
  UploadResponse,
} from "./types";
import { shrinkPhoto } from "./lib/shrinkPhoto";

const BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:8080/api").replace(
  /\/$/,
  "",
);

const TOKEN_KEY = "bergeerd_admin_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// Custom error carrying the parsed body so callers can show field errors.
export class HttpError extends Error {
  status: number;
  body: ApiError | null;
  constructor(status: number, body: ApiError | null, message: string) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  auth = true,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new HttpError(0, null, "اتصال به سرور برقرار نشد. اینترنت را بررسی کنید و دوباره تلاش کنید.");
  }

  // 204 or empty body -> return null cast.
  if (res.status === 204) {
    return null as T;
  }

  if (!res.ok) {
    // The CDN in front of bergeerd.ir replaces 4xx bodies with its own HTML
    // page, so the API's JSON error (and field errors) may not arrive.
    let body: ApiError | null = null;
    try {
      body = JSON.parse(await res.text());
    } catch {
      body = null;
    }
    if (res.status === 401 && auth) {
      // Expired session: AuthProvider listens for "storage" and shows the login page.
      clearToken();
      window.dispatchEvent(new Event("storage"));
    }
    const message = body?.error || STATUS_MESSAGES[res.status] || `خطای سرور (${res.status})`;
    throw new HttpError(res.status, body, message);
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  // The backend wraps payloads in { "data": ... }.
  return (data?.data ?? data) as T;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "اطلاعات واردشده معتبر نیست؛ فیلدها را بررسی کنید (مثلاً شناسهٔ تکراری).",
  401: "نشست شما تمام شده؛ دوباره وارد شوید.",
  404: "مورد درخواستی پیدا نشد.",
  413: "فایل بیش از حد بزرگ است.",
};

// ----- Auth -----
const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

export function login(username: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>("/auth/login", json("POST", { username, password }), false);
}

// ----- Menu items -----
export function listMenuItems(): Promise<MenuItem[]> {
  return request<MenuItem[]>("/admin/menu");
}

export function createMenuItem(input: MenuItemInput): Promise<MenuItem> {
  return request<MenuItem>("/admin/menu", json("POST", input));
}

export function updateMenuItem(id: string, input: MenuItemInput): Promise<MenuItem> {
  return request<MenuItem>(`/admin/menu/${id}`, json("PUT", input));
}

export function deleteMenuItem(id: string): Promise<void> {
  return request<void>(`/admin/menu/${id}`, { method: "DELETE" });
}

/** Puts the items of a category in this order; returns the whole menu. */
export function reorderMenuItems(category: string, ids: string[]): Promise<MenuItem[]> {
  return request<MenuItem[]>("/admin/menu/order", json("PUT", { category, ids }));
}

// ----- Categories -----
export function listCategories(): Promise<Category[]> {
  return request<Category[]>("/admin/categories");
}

export function createCategory(input: CategoryInput): Promise<Category> {
  return request<Category>("/admin/categories", json("POST", input));
}

export function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  return request<Category>(`/admin/categories/${id}`, json("PUT", input));
}

export function deleteCategory(id: string): Promise<void> {
  return request<void>(`/admin/categories/${id}`, { method: "DELETE" });
}

/** Puts the categories in this order and returns them. */
export function reorderCategories(ids: string[]): Promise<Category[]> {
  return request<Category[]>("/admin/categories/order", json("PUT", { ids }));
}

// ----- Image upload -----
export async function uploadImage(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("image", await shrinkPhoto(file));
  return request<UploadResponse>("/admin/upload", {
    method: "POST",
    body: form,
  });
}
