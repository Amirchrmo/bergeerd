import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { FALLBACK_MENU } from "./fallback";
import type { Contact, ItemLayer, Menu, MenuItem, MenuSectionData } from "./types";

// e.g. "/api" in production, "http://localhost:8080/api" in development.
const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

interface ApiMenuItem {
  id: string;
  name: string;
  description: string;
  price: string;
  image_url: string;
  image_alt: string;
  /** null for items last saved before there was a layer editor. */
  layers: ItemLayer[] | null;
  order: number;
}

interface ApiSection {
  category: string;
  title: string;
  order: number;
  items: ApiMenuItem[];
}

interface ApiContact {
  address: string;
  phone: string;
  hours: string;
  map_url: string;
  map_embed_url: string;
  instagram: string;
}

function mapContact(c: ApiContact): Contact {
  return {
    address: c.address ?? "",
    phone: c.phone ?? "",
    hours: c.hours ?? "",
    mapUrl: c.map_url ?? "",
    mapEmbedUrl: c.map_embed_url ?? "",
    instagram: c.instagram ?? "",
  };
}

/**
 * Asks for the small copy of an uploaded photo (web/photos/ on the server; the
 * photo itself if there is none). The address differs from the photo's own
 * because the CDN keeps what it once sent for an address for a year.
 */
const smallPhoto = (url: string) => (url?.includes("/bergeerd-minio/") ? `${url}?small` : url);

function mapItem(it: ApiMenuItem): MenuItem {
  return {
    id: it.id,
    name: it.name,
    description: it.description,
    price: it.price,
    image: smallPhoto(it.image_url),
    imageAlt: it.image_alt,
    layers: it.layers ?? [],
    order: it.order,
  };
}

// The API returns categories and items already in display order.
function mapSections(sections: ApiSection[]): MenuSectionData[] {
  return sections.map((s) => ({
    category: s.category,
    title: s.title || s.category,
    order: s.order,
    items: s.items.map(mapItem),
  }));
}

async function fetchMenu(): Promise<Menu> {
  try {
    if (!API_URL) throw new Error("VITE_API_URL is not set");
    // no-store: always hit the network so admin edits show up on refetch.
    // The path is the one older copies of the site use as well.
    const res = await fetch(`${API_URL}/branches/default/menu`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`menu API returned ${res.status}`);
    const { data } = (await res.json()) as {
      data: { branch: ApiContact; sections: ApiSection[] };
    };
    const sections = mapSections(data.sections);
    return {
      contact: mapContact(data.branch),
      sections: sections.length > 0 ? sections : FALLBACK_MENU.sections,
    };
  } catch (err) {
    console.warn("[menu] API unavailable, using static fallback:", err);
    return FALLBACK_MENU;
  }
}

/**
 * What the page shows until the API answers: the static menu without its
 * photos, so phones do not download a set that is replaced a moment later.
 * If the answer takes longer than PHOTO_WAIT, the static photos are shown.
 */
const PHOTO_WAIT = 3000;
const PENDING_MENU: Menu = {
  ...FALLBACK_MENU,
  sections: FALLBACK_MENU.sections.map((s) => ({
    ...s,
    items: s.items.map((it) => ({ ...it, image: "" })),
  })),
};

/**
 * Loads the menu. The page renders instantly from the static copy; staleTime 0
 * + refetchOnWindowFocus make admin edits appear as soon as the visitor
 * returns to the tab.
 */
export function useMenu(): Menu {
  const { data } = useQuery({
    queryKey: ["menu"],
    queryFn: fetchMenu,
    initialData: PENDING_MENU,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), PHOTO_WAIT);
    return () => clearTimeout(t);
  }, []);
  return waited && data === PENDING_MENU ? FALLBACK_MENU : data;
}
