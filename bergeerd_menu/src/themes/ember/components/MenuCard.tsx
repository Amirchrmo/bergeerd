import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Heart, Layers, LoaderCircle } from "lucide-react";
import BurgerStack from "@/themes/ember/components/burger/BurgerStack";
import { knownLayers, loadLayers } from "@/themes/ember/components/burger/layers";
import { toPersianDigits } from "@/core/format";
import type { ItemLayer } from "@/core/types";
import { usePhotosReleased } from "@/lib/photoHold";
import { cn } from "@/lib/utils";

export interface MenuCardProps {
  name: string;
  /** Only tells whether fries come with it; it is not displayed. */
  description: string;
  /** What a tap takes apart, top to bottom; without any, the card is just a photo. */
  layers?: ItemLayer[];
  price: string;
  image: string;
  imageAlt: string;
  /** Section title the item belongs to (e.g. "برگرها"). */
  category: string;
  /** Position in its section, used to stagger the entrance. */
  index?: number;
  /** Wide, side-by-side layout (used when a section has a single item). */
  wide?: boolean;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/** Two frames: the closed burger has been drawn, so opening it is animated. */
const drawn = () =>
  new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

/**
 * Menu card.
 *
 * Every card shows its photo. A click or tap (or Enter/Space) on a burger or
 * sandwich takes it apart into its layers, and another one puts it back
 * together; scrolling never does either.
 */
const MenuCard = ({
  name,
  description,
  layers: chosen,
  price,
  image,
  imageAlt,
  category,
  index = 0,
  wide = false,
}: MenuCardProps) => {
  const layers = useMemo(() => knownLayers(chosen), [chosen]);
  const opens = layers.length > 0;
  const withFries = opens && /سیب[\s\u200c]*زمینی/.test(description);
  const released = usePhotosReleased();
  const photo = released ? image : "";

  /* ---- open / close ---- */
  const [open, setOpen] = useState(false);
  // The layers are added to the page by the first tap.
  const [mounted, setMounted] = useState(false);
  // On a slow connection a tap can come before the pictures have.
  const [waiting, setWaiting] = useState(false);
  const opening = useRef(false);
  // The live menu may change the layers meanwhile.
  const latest = useRef(layers);
  useEffect(() => {
    latest.current = layers;
  }, [layers]);

  const toggle = async () => {
    // Tapping again while it waits changes nothing: it is about to open.
    if (!opens || opening.current) return;
    if (open) {
      setOpen(false);
      return;
    }
    opening.current = true;
    setMounted(true);
    const slow = setTimeout(() => setWaiting(true), 120);
    for (let loaded = null; loaded !== latest.current; ) {
      loaded = latest.current;
      await loadLayers(loaded, true);
      await drawn();
    }
    clearTimeout(slow);
    opening.current = false;
    setWaiting(false);
    setOpen(true);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  };

  const [liked, setLiked] = useState(
    () => typeof window !== "undefined" && !!getLikes()[name],
  );
  const toggleLike = () => {
    setLiked((prev) => {
      const next = !prev;
      const likes = getLikes();
      if (next) likes[name] = true;
      else delete likes[name];
      try {
        localStorage.setItem("bergeerd_likes", JSON.stringify(likes));
      } catch {
        /* ignore quota / privacy errors */
      }
      return next;
    });
  };

  return (
    <motion.article
      initial={{ opacity: 0, transform: "translateY(40px)" }}
      whileInView={{ opacity: 1, transform: "translateY(0px)" }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.8, ease: EASE_OUT_EXPO, delay: (index % 3) * 0.07 }}
      className={cn(
        "group relative flex h-full flex-col rounded-[28px]",
        wide && "md:flex-row md:items-stretch",
        "glass-rim border bg-card p-2 transition-[border-color] duration-500",
        open ? "border-gold/50" : "border-white/[0.08] hover:border-white/20",
      )}
    >
      {/* ---------- stage ---------- */}
      <div
        role={opens ? "button" : undefined}
        tabIndex={opens ? 0 : undefined}
        aria-expanded={opens ? open : undefined}
        aria-busy={waiting || undefined}
        aria-label={
          opens ? `${open ? "جمع کردن" : "نمایش"} لایه‌های ${name}` : undefined
        }
        onClick={toggle}
        onKeyDown={onKeyDown}
        className={cn(
          "relative aspect-square shrink-0 select-none overflow-hidden rounded-[22px] bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold",
          opens && "cursor-pointer",
          wide && "md:w-1/2",
        )}
        style={{ WebkitTapHighlightColor: "transparent" }}
      >
        <img
          src={photo || undefined}
          alt={photo ? imageAlt : ""}
          loading="lazy"
          decoding="async"
          // The layers come right after the photo, so that a tap finds them ready.
          onLoad={() => loadLayers(layers)}
          draggable={false}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out",
            open ? "scale-110" : "[@media(hover:hover)]:group-hover:scale-[1.04]",
          )}
        />

        {/* Everything over the photo; the browser skips it for off-screen cards. */}
        <div className="absolute inset-0 [content-visibility:auto]">
          {/* bottom scrim (always) */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/25" />

          {/* the photo steps back, and the burger comes apart */}
          {opens && mounted && (
            <>
              <div
                className={cn(
                  "pointer-events-none absolute inset-0 bg-[radial-gradient(60%_55%_at_34%_52%,hsl(8_85%_32%/0.55),transparent_70%),linear-gradient(hsl(20_30%_4%/0.82),hsl(20_30%_4%/0.9))] transition-opacity",
                  open ? "opacity-100 duration-200" : "opacity-0 delay-[620ms] duration-300",
                )}
              />
              <BurgerStack
                layers={layers}
                open={open}
                className="pointer-events-none !absolute inset-y-[4%] left-[3%]"
              />
              <ul className="sr-only">
                {layers.map((l, i) => l.label && <li key={i}>{l.label}</li>)}
              </ul>
            </>
          )}

          {/* category */}
          <span className="glass pointer-events-none absolute right-3 top-3 rounded-full px-3 py-1 font-body text-[11px] font-medium text-white">
            {category}
          </span>

          {/* like */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleLike();
            }}
            aria-label={liked ? "حذف از علاقه‌مندی" : "افزودن به علاقه‌مندی"}
            aria-pressed={liked}
            className={cn(
              "glass absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full text-white transition-colors duration-300",
              liked && "bg-primary",
            )}
          >
            <motion.span
              key={liked ? "on" : "off"}
              initial={{ scale: 0.6 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 14 }}
            >
              <Heart className={cn("h-4 w-4", liked && "fill-current")} />
            </motion.span>
          </button>

          {/* what a tap does */}
          {opens && (
            <span className="glass pointer-events-none absolute bottom-3 right-3 flex items-center gap-2 rounded-full px-3 py-1.5 font-body text-[11px] font-semibold text-white">
              {waiting ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Layers className="h-3.5 w-3.5" />
              )}
              {waiting ? "یه لحظه…" : open ? "بزن تا جمع شه" : "بزن تا باز شه"}
            </span>
          )}

          {withFries && (
            <span className="glass pointer-events-none absolute bottom-3 left-3 rounded-full px-2.5 py-1 font-body text-[11px] text-gold">
              + سیب‌زمینی
            </span>
          )}
        </div>
      </div>

      {/* ---------- body ---------- */}
      <div
        className={cn(
          "flex flex-1 flex-col px-3 pb-3 pt-4",
          wide && "md:justify-center md:px-8 md:py-8",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            className={cn(
              "font-display text-2xl leading-tight transition-colors duration-300",
              wide && "md:text-4xl",
              open ? "text-gold" : "text-cream",
            )}
          >
            {name}
          </h3>
          {opens && (
            <span className="mt-1 flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 font-body text-[11px] text-muted-foreground">
              <Layers className="h-3 w-3" />
              {toPersianDigits(layers.length)} لایه
            </span>
          )}
        </div>

        <div
          className={cn(
            "mt-auto flex items-end justify-between pt-4",
            wide && "md:mt-8",
          )}
        >
          <span className="h-px flex-1 bg-gradient-to-l from-white/15 to-transparent" />
          <p className="mr-4 flex items-baseline gap-1.5 font-display text-cream">
            <span className="text-3xl leading-none">{price}</span>
            <span className="font-body text-xs text-muted-foreground">
              تومان
            </span>
          </p>
        </div>
      </div>
    </motion.article>
  );
};

/** Helpers for persisting "likes" across the menu. */
function getLikes(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem("bergeerd_likes") || "{}");
  } catch {
    return {};
  }
}

export default MenuCard;
