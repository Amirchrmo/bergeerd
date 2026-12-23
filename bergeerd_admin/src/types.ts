// Shared types mirroring the Go backend models.

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: string;
  image_url: string;
  image_alt: string;
  category: string;
  order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Payload for item create/update. */
export interface MenuItemInput {
  name?: string;
  description?: string;
  price?: string;
  image_url?: string;
  image_alt?: string;
  category?: string;
  order?: number;
  is_active?: boolean;
}

export interface Category {
  id: string;
  slug: string;
  title: string;
  order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Payload for category create/update. */
export interface CategoryInput {
  slug?: string;
  title?: string;
  order?: number;
  is_active?: boolean;
}

export interface LoginResponse {
  token: string;
  admin: { username: string };
}

export interface UploadResponse {
  url: string;
  object: string;
  size: number;
  mime_type: string;
}

/** Normalized API error returned by the backend. */
export interface ApiError {
  error: string;
  fields?: Record<string, string>;
}
