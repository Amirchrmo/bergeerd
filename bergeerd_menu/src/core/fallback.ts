/**
 * Offline copy of the menu. The site renders it instantly while the API loads
 * and keeps showing it if the API cannot be reached, so a scanned QR code
 * always opens a menu. Contact details mirror seeder.DefaultBranch in
 * bergeerd_api.
 */
import type { ItemLayer, Menu, MenuItem } from "./types";
import classicBurger from "@/assets/web/real-classic.webp";
import karamel from "@/assets/web/real-karamel.webp";
import spoicy from "@/assets/web/real-spoicy.webp";
import chiz from "@/assets/web/real-chiz.webp";
import mash from "@/assets/web/real-mashroom.webp";
import doody from "@/assets/web/real-doody.webp";
import mahali from "@/assets/web/real-mahali.webp";
import beyken from "@/assets/web/real-beyken.webp";
import chiken from "@/assets/web/real-chiken.webp";

import friesImage from "@/assets/web/sibzamini.webp";
import topImage from "@/assets/web/top.webp";
import beefPatty from "@/assets/web/toppings/beef-patty.webp";
import caramelizedOnion from "@/assets/web/toppings/caramelized-onion.webp";
import mushrooms from "@/assets/web/toppings/mushrooms.webp";
import smokedCheese from "@/assets/web/toppings/smoked-cheese.webp";
import cheddar from "@/assets/web/toppings/cheddar.webp";
import cola from "@/assets/web/drinks/cola.webp";
import zero from "@/assets/web/drinks/zero.webp";
import fanta from "@/assets/web/drinks/fanta.webp";
import garlicSauce from "@/assets/web/sauces/garlic.webp";
import jalapenoSauce from "@/assets/web/sauces/jalapeno.webp";
import smokySauce from "@/assets/web/sauces/smoky.webp";
import mangoChiliSauce from "@/assets/web/sauces/mango-chili.webp";

/* Layers of the burgers and the sandwich, top to bottom; seeder.go has the same. */
const layer = (kind: string, label: string): ItemLayer => ({ kind, label });
const sauce = layer("sauceBurger", "سس برگرد");
const garlic = layer("sauceGarlic", "سس سیر");
const lettuce = layer("lettuce", "کاهو");
const tomato = layer("tomato", "گوجه");
const onion = layer("onion", "پیاز");
const pickles = layer("pickles", "خیارشور");
const basil = layer("basil", "ریحان");
const burger = (...fillings: ItemLayer[]) => [
  layer("bunTop", "نان کره‌ای"),
  ...fillings,
  layer("patty", "۱۳۰ گرم گوشت"),
  layer("bunBottom", ""),
];

const burgers: MenuItem[] = [
  {
    id: "classic-burger",
    name: "کلاسیک برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با کاهو تازه،پیاز، گوجه، خیارشور و سس برگرد روی نان کره ای به همراه سیب زمینی.",
    layers: burger(sauce, lettuce, tomato, onion, pickles),
    price: "۵۹۰",
    image: classicBurger,
    imageAlt: "برگر کلاسیک با مخلفات تازه",
  },
  {
    id: "caramel-burger",
    name: "کارامل برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با پیاز کاراملی، کاهو تازه، گوجه، خیارشور و سس برگرد روی نان کره ای به همراه سیب زمینی.",
    layers: burger(sauce, lettuce, tomato, pickles, layer("caramelOnion", "پیاز کاراملی")),
    price: "۶۶۰",
    image: karamel,
    imageAlt: "برگر کارامل با مخلفات تازه",
  },
  {
    id: "spoysi-burger",
    name: "اسپایسی برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با هالوپینو تند، کاهو تازه، گوجه، خیارشور و سس برگرد روی نان کره ای به همراه سیب زمینی.",
    layers: burger(sauce, lettuce, tomato, pickles, layer("jalapeno", "هالوپینو")),
    price: "۶۴۰",
    image: spoicy,
    imageAlt: "برگر کارامل با مخلفات تازه",
  },
  {
    id: "cheese-burger",
    name: "چیز برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با دو ورق پنیر چدار ذوب شده، کاهو تازه، گوجه، خیارشور و سس برگرد روی نان کره ای به همراه سیب زمینی.",
    layers: burger(sauce, lettuce, tomato, pickles, layer("cheddar", "پنیر چدار")),
    price: "۶۶۰",
    image: chiz,
    imageAlt: "چیزبرگر با پنیر ذوب شده",
  },
  {
    id: "mushroom-burger",
    name: "ماشروم برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با سس قارچ، کاهو تازه، گوجه،خیارشور و پیازچه روی نان کره ای به همراه سیب زمینی.",
    layers: burger(lettuce, tomato, layer("scallion", "پیازچه"), pickles, layer("mushroom", "سس قارچ")),
    price: "۶۹۰",
    image: mash,
    imageAlt: "ماشروم برگر با قارچ تازه",
  },
  {
    id: "smoky-burger",
    name: "دودی برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با دو ورق پنیر دودی، کاهو تازه،پاپریکای کبابی، گوجه، خیارشور و سس برگرد روی نان کره ای به همراه سیب زمینی.",
    layers: burger(sauce, lettuce, tomato, pickles, layer("paprika", "پاپریکای کبابی"), layer("smokedCheese", "پنیر دودی")),
    price: "۶۹۰",
    image: doody,
    imageAlt: "برگر دودی با طعم باربیکیو",
  },
  {
    id: "local-burger",
    name: "محلی برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با پنیر لیقوان، ریحان تازه، گوجه و سس سیر روی نان کره ای به همراه سیب زمینی.",
    layers: burger(garlic, tomato, basil, layer("whiteCheese", "پنیر لیقوان")),
    price: "۶۶۰",
    image: mahali,
    imageAlt: "برگر محلی با مواد محلی",
  },
  {
    id: "bacon-burger",
    name: "بیکن برگرد",
    description:
      "۱۳۰ گرم گوشت گوساله آبدار با بیکن دودی، کاهو تازه،پیاز، گوجه، خیارشور و سس برگرد روی نان کره ای به همراه سیب زمینی",
    layers: burger(sauce, lettuce, tomato, onion, pickles, layer("bacon", "بیکن دودی")),
    price: "۷۲۰",
    image: beyken,
    imageAlt: "برگر بیکن دودی",
  },
];

const sandwiches: MenuItem[] = [
  {
    id: "chicken-sandwich",
    name: "ساندویچ مرغ",
    description:
      "۱۲۰ گرم فیله مرغ با خیار، گوجه، ریحان تازه، و سس انبه و چیلی روی نان چاپاتا کره ای به همراه سیب زمینی.",
    layers: [
      layer("ciabattaTop", "نان چاپاتا"),
      layer("sauceMango", "سس انبه و چیلی"),
      tomato,
      layer("cucumber", "خیار"),
      basil,
      layer("chicken", "۱۲۰ گرم فیله مرغ"),
      layer("ciabattaBottom", ""),
    ],
    price: "۵۲۰",
    image: chiken,
    imageAlt: "ساندویچ مرغ",
  },
];

const fries: MenuItem[] = [
  {
    id: "classic-fries",
    name: "سیب زمینی",
    description: "سیب‌زمینی طلایی و ترد با ادویه برگرد.",
    price: "۲۶۰",
    image: friesImage,
    imageAlt: "سیب‌زمینی طلایی ترد",
  },
];
const toppings: MenuItem[] = [
  {
    id: "classic-topping",
    name: "گوشت ۶۵ گرمی اضافه",
    description: "",
    price: "۱۴۰",
    image: beefPatty,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "بیکن",
    description: "",
    price: "۱۲۰",
    image: topImage,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "پیاز کاراملی",
    description: "",
    price: "۶۰",
    image: caramelizedOnion,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "قارچ",
    description: "",
    price: "۶۰",
    image: mushrooms,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "هالوپینو",
    description: "",
    price: "۵۰",
    image: topImage,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "پنیر دودی",
    description: "",
    price: "۵۵",
    image: smokedCheese,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "پنیر چدار",
    description: "",
    price: "۵۵",
    image: cheddar,
    imageAlt: "تاپینگ اضافه",
  },
  {
    id: "classic-topping",
    name: "سس سیر",
    description: "",
    price: "۵۰",
    image: garlicSauce,
    imageAlt: "سس سیر",
  },
  {
    id: "classic-topping",
    name: "سس هالوپینو",
    description: "",
    price: "۵۰",
    image: jalapenoSauce,
    imageAlt: "سس هالوپینو",
  },
  {
    id: "classic-topping",
    name: "سس دودی",
    description: "",
    price: "۷۰",
    image: smokySauce,
    imageAlt: "سس دودی",
  },
  {
    id: "classic-topping",
    name: "سس چیلی انبه",
    description: "",
    price: "۶۰",
    image: mangoChiliSauce,
    imageAlt: "سس چیلی انبه",
  },
  
];

const drinks: MenuItem[] = [
  {
    id: "classic-cola",
    name: "کولا",
    description: "کولا با یخ.",
    price: "۸۵",
    image: cola,
    imageAlt: "کولا خنک‌کننده با یخ",
  },
  {
    id: "zero-cola",
    name: "زیرو",
    description: "کولا زیرو بدون قند با یخ.",
    price: "۸۵",
    image: zero,
    imageAlt: "کولا زیرو بدون قند",
  },
  {
    id: "fanta",
    name: "فانتا",
    description: "نوشابه پرتغالی به همراه یخ",
    price: "۸۵",
    image: fanta,
    imageAlt: "نوشابه پرتغالی تازه و خنک",
  },
];

export const FALLBACK_MENU: Menu = {
  contact: {
    address: "اردبیل، پارک شهریار",
    phone: "+98 919 399 8029",
    hours: "هر روز ۱۲ تا ۱۵ : ۱۱",
    mapUrl: "https://maps.app.goo.gl/SuFQPrsjuxGb5SuD6",
    mapEmbedUrl:
      "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d302.68466979882555!2d48.2776719!3d38.239354!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x4018976cca86421b%3A0xebf6da6d1445251e!2sBergeerd%20%7C%20%D8%A8%D8%B1%DA%AF%D8%B1%D8%AF%E2%80%AD!5e1!3m2!1sen!2s!4v1732873870000!5m2!1sen!2s",
    instagram: "bergeerd",
  },
  sections: [
    { category: "burgers", title: "برگرها", order: 1, items: burgers },
    { category: "sandwiches", title: "ساندویچ‌ها", order: 2, items: sandwiches },
    { category: "fries", title: "سیب‌زمینی", order: 3, items: fries },
    { category: "toppings", title: "میتونی اضافه کنی...", order: 4, items: toppings },
    { category: "drinks", title: "نوشیدنی‌ها", order: 5, items: drinks },
  ],
};
