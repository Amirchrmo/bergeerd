import { useEffect, useMemo, useRef, useState } from "react";
import {
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { Heart, Layers } from "lucide-react";
import BurgerStack from "@/themes/ember/components/burger/BurgerStack";
import { parseBurgerRecipe } from "@/themes/ember/lib/burgerLayers";
import { toPersianDigits } from "@/core/format";
import { cn } from "@/lib/utils";

export interface MenuCardProps {
  name: string;
  /** Used only to work out the burger's layers; it is not displayed. */
  description: string;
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
/**
 * The band of the viewport in which a burger opens by itself: its photo has
 * to reach the middle quarter of the screen.
 */
const FOCUS_BAND = "-38% 0px -38% 0px";
/** Set once something has faded out, so its glass blur stops costing work. */
const HIDDEN = { visibility: "hidden" } as const;

/**
 * Menu card.
 *
 * Burgers and sandwiches open into an exploded view of their layers by
 * themselves as they scroll through the middle of the screen, and fall back
 * together as they leave it. A click or tap (or Enter/Space) collapses an
 * open burger and opens a closed one; that choice holds until the card
 * leaves the band. Every card also has a pointer-driven tilt and photo
 * parallax, plus the "like" heart.
 */
const MenuCard = ({
  name,
  description,
  price,
  image,
  imageAlt,
  category,
  index = 0,
  wide = false,
}: MenuCardProps) => {
  const recipe = useMemo(() => parseBurgerRecipe(description), [description]);
  const reduced = useReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const inFocus = useInView(stageRef, { margin: FOCUS_BAND });
  const onScreen = useInView(stageRef, { margin: "100px 0px" });
  // The visitor's own open/closed choice; null = follow the scroll.
  const [choice, setChoice] = useState<boolean | null>(null);
  useEffect(() => setChoice(null), [inFocus]);
  const open = !!recipe && (choice ?? inFocus);

  // The burger illustration is only mounted after the first interaction.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);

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

  /* ---- pointer tilt / parallax (mouse only) ---- */
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const spring = { stiffness: 150, damping: 18, mass: 0.6 };
  const sx = useSpring(px, spring);
  const sy = useSpring(py, spring);
  const rotateY = useTransform(sx, [-0.5, 0.5], [-7, 7]);
  const rotateX = useTransform(sy, [-0.5, 0.5], [6, -6]);
  const photoX = useTransform(sx, [-0.5, 0.5], [12, -12]);
  const photoY = useTransform(sy, [-0.5, 0.5], [10, -10]);
  const glowX = useTransform(sx, [-0.5, 0.5], [0, 100]);
  const glowY = useTransform(sy, [-0.5, 0.5], [0, 100]);
  const glare = useMotionTemplate`radial-gradient(420px circle at ${glowX}% ${glowY}%, hsl(0 0% 100% / 0.16), transparent 45%)`;

  /* ---- open / close ---- */
  const toggle = () => setChoice(!open);

  const onPointerLeave = () => {
    px.set(0);
    py.set(0);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onClick = () => {
    if (recipe) toggle();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!recipe) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  };

  const layerCount = recipe?.layers.length ?? 0;

  return (
    <motion.article
      initial={{ opacity: 0, y: 56 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.9,
        ease: EASE_OUT_EXPO,
        delay: (index % 3) * 0.09,
      }}
      className={cn(
        "group relative flex h-full flex-col rounded-[28px]",
        wide && "md:flex-row md:items-stretch",
        "glass-rim border bg-card p-2 transition-[border-color] duration-500",
        open ? "border-gold/50" : "border-white/[0.08] hover:border-white/20",
      )}
    >
      {/* ---------- stage ---------- */}
      <div
        role={recipe ? "button" : undefined}
        tabIndex={recipe ? 0 : undefined}
        aria-expanded={recipe ? open : undefined}
        aria-label={
          recipe ? `${open ? "جمع کردن" : "نمایش"} لایه‌های ${name}` : undefined
        }
        ref={stageRef}
        onPointerLeave={onPointerLeave}
        onPointerMove={onPointerMove}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className={cn(
          "relative aspect-square shrink-0 select-none overflow-hidden rounded-[22px] bg-black [perspective:900px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold",
          recipe && "cursor-pointer",
          wide && "md:w-1/2",
        )}
        style={{ WebkitTapHighlightColor: "transparent" }}
      >
        <motion.div
          className="absolute inset-0"
          style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        >
          <motion.img
            src={image || undefined}
            alt={image ? imageAlt : ""}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-[-14px] h-[calc(100%+28px)] w-[calc(100%+28px)] max-w-none object-cover"
            style={{ x: photoX, y: photoY }}
            animate={{ scale: open ? 1.14 : 1 }}
            transition={{ duration: 0.9, ease: EASE_OUT_EXPO }}
          />
        </motion.div>

        {/* Everything over the photo. Off-screen cards skip it entirely: glass
            blurs and the burger's many layers are what phones struggle with. */}
        <div className="absolute inset-0 [content-visibility:auto]">
          {/* bottom scrim (always) */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/25" />

          {/* pointer glare */}
          <motion.div
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            style={{ background: glare }}
          />

          {/* darkening + ember glow when open */}
          {recipe && (
            <motion.div
              className="pointer-events-none absolute inset-0"
              initial={false}
              animate={{ opacity: open ? 1 : 0 }}
              transition={{ duration: open ? 0.45 : 0.5, delay: open ? 0 : 0.3 }}
              style={{
                background:
                  "radial-gradient(60% 55% at 34% 52%, hsl(8 85% 32% / 0.55), transparent 70%), linear-gradient(hsl(20 30% 4% / 0.82), hsl(20 30% 4% / 0.9))",
              }}
            />
          )}

          {/* exploded burger */}
          {recipe && mounted && (
            <motion.div
              className="pointer-events-none absolute inset-y-[4%] left-[3%]"
              initial={{ opacity: 0, y: 26, scale: 0.88 }}
              animate={
                open
                  ? { opacity: 1, y: 0, scale: 1, visibility: "visible" }
                  : { opacity: 0, y: 14, scale: 0.94, transitionEnd: HIDDEN }
              }
              transition={
                open
                  ? { duration: 0.4, ease: EASE_OUT_EXPO }
                  : // Let the layers fall back together before fading out.
                    { duration: 0.35, delay: 0.38, ease: "easeIn" }
              }
            >
              <BurgerStack
                recipe={recipe}
                open={open}
                viewHeight={340}
                maxGap={26}
                labels="side"
                parallax={sx}
                className="h-full"
              />
            </motion.div>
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

          {/* interaction hint */}
          {recipe && (
            <motion.span
              className="glass pointer-events-none absolute bottom-3 right-3 flex items-center gap-2 rounded-full px-3 py-1.5 font-body text-[11px] font-semibold text-white"
              animate={
                open
                  ? { opacity: 0, y: 8, transitionEnd: HIDDEN }
                  : { opacity: 1, y: 0, visibility: "visible" }
              }
              transition={{ duration: 0.3 }}
            >
              <span className="relative flex h-2 w-2">
                {/* Browsers run endless animations in skipped content on the main thread. */}
                {onScreen && (
                  <span className="absolute inset-0 animate-ping-slow rounded-full bg-primary" />
                )}
                <span className="relative h-2 w-2 rounded-full bg-primary" />
              </span>
              <Layers className="h-3.5 w-3.5" />
              <span>بزن تا باز شه</span>
            </motion.span>
          )}

          {/* close hint */}
          {recipe && (
            <motion.span
              className="glass pointer-events-none absolute bottom-3 right-3 rounded-full px-3 py-1.5 font-body text-[11px] text-white/90"
              initial={false}
              animate={
                open
                  ? { opacity: 1, visibility: "visible" }
                  : { opacity: 0, transitionEnd: HIDDEN }
              }
              transition={{ duration: 0.3, delay: open ? 0.6 : 0 }}
            >
              بزن تا جمع شه
            </motion.span>
          )}

          {recipe?.withFries && (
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
          {recipe && (
            <span className="mt-1 flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 font-body text-[11px] text-muted-foreground">
              <Layers className="h-3 w-3" />
              {toPersianDigits(layerCount)} لایه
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
