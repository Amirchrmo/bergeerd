/** One layer of the animation that takes a burger apart. */
export interface ItemLayer {
  /** Name of its picture in assets/web/layers/. */
  kind: string;
  /** Text shown next to it; may be empty. */
  label: string;
}

/** A menu item in the shape the page renders. */
export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: string;
  /** Photo URL; empty while the first API response is still on its way. */
  image: string;
  imageAlt: string;
  /** Top to bottom, as chosen in the admin panel; none for an item that does not open. */
  layers?: ItemLayer[];
  /** Display order within its category; lower first. */
  order?: number;
}

/** One category of the menu, with its visible items in order. */
export interface MenuSectionData {
  /** Category slug; stable when the title is edited. */
  category: string;
  title: string;
  order?: number;
  items: MenuItem[];
}

/** The restaurant's contact details. Any field may be empty. */
export interface Contact {
  address: string;
  phone: string;
  hours: string;
  mapUrl: string;
  mapEmbedUrl: string;
  instagram: string;
}

export interface Menu {
  contact: Contact;
  sections: MenuSectionData[];
}
