// Shared types mirroring the Go backend models.

/** One layer of the animation that takes a burger apart. */
export interface ItemLayer {
  /** Name of its picture; see lib/layers.ts. */
  kind: string;
  /** Text shown next to it on the website; may be empty. */
  label: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: string;
  image_url: string;
  image_alt: string;
  category: string;
  /** Top to bottom; null for items saved before there was a layer editor. */
  layers: ItemLayer[] | null;
  /** Position in its category, from 1. Changed by dragging (reorderMenuItems). */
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
  layers?: ItemLayer[];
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
