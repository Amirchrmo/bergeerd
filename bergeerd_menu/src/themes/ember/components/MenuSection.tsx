import { motion } from "motion/react";
import MenuCard, { type MenuCardProps } from "./MenuCard";
import { toPersianDigits } from "@/core/format";
import type { ItemLayer } from "@/core/types";

interface MenuItem {
  id: string;
  name: string;
  description: string;
  layers?: ItemLayer[];
  price: string;
  image: string;
  imageAlt: string;
  /** Display priority — lower values are higher priority (shown further right). */
  order?: number;
}

interface MenuSectionProps {
  title: string;
  items: MenuItem[];
  /** Stable id used as the scroll-spy target. Defaults to a slug of the title. */
  sectionId?: string;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const slugify = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^؀-ۿ\w-]/g, "");

/**
 * A menu category: editorial heading (title, item count, a rule that
 * draws in on scroll) and a responsive RTL grid. Sections whose items have
 * neither a description nor layers (add-ons such as toppings and sauces) use
 * compact tiles.
 */
const MenuSection = ({
  title,
  items,
  sectionId,
}: MenuSectionProps) => {
  // Ascending by order → first DOM node = highest priority (far right in RTL).
  // Items without one (the static menu) stay as listed, so that nothing moves
  // when the API answers.
  const sortedItems = [...items].sort(
    (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER),
  );
  // By name, so that a card the visitor has already tapped survives that too.
  const keys = sortedItems.map(
    ({ name }, i) => `${name}-${sortedItems.slice(0, i).filter((it) => it.name === name).length}`,
  );

  const id = sectionId || `section-${slugify(title)}`;
  const compact = sortedItems.every((it) => !it.description?.trim() && !it.layers?.length);

  return (
    <section id={id} className="scroll-mt-28 py-12 md:py-16">
      {/* Heading — the block is the in-view trigger; children follow. */}
      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.5 }}
        className="mb-10 flex items-end md:mb-14"
      >
        <div className="min-w-0 flex-1 pb-1">
          <div className="overflow-hidden pb-1">
            <motion.h2
              variants={{
                hidden: { transform: "translateY(105%)" },
                show: { transform: "translateY(0%)" },
              }}
              transition={{ duration: 0.9, ease: EASE_OUT_EXPO, delay: 0.05 }}
              className="font-display text-4xl leading-tight text-white md:text-6xl"
            >
              {title}
            </motion.h2>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <motion.span
              variants={{
                hidden: { transform: "scaleX(0)" },
                show: { transform: "scaleX(1)" },
              }}
              transition={{ duration: 1.2, ease: EASE_OUT_EXPO, delay: 0.15 }}
              className="h-px flex-1 origin-right bg-gradient-to-l from-white/80 via-white/30 to-transparent"
            />
            <span className="glass shrink-0 rounded-full px-2.5 py-0.5 font-body text-xs text-white">
              {toPersianDigits(sortedItems.length)} آیتم
            </span>
          </div>
        </div>
      </motion.div>

      {compact ? (
        <div
          dir="rtl"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4"
        >
          {sortedItems.map((item, i) => (
            <CompactItem key={keys[i]} item={item} index={i} />
          ))}
        </div>
      ) : (
        <div
          dir="rtl"
          className={
            sortedItems.length === 1
              ? "mx-auto max-w-4xl"
              : "grid grid-cols-1 gap-5 sm:grid-cols-2 md:gap-6 xl:grid-cols-3"
          }
        >
          {sortedItems.map((item, i) => (
            <MenuCard
              key={keys[i]}
              name={item.name}
              description={item.description}
              layers={item.layers}
              price={item.price}
              image={item.image}
              imageAlt={item.imageAlt}
              category={title}
              index={i}
              wide={sortedItems.length === 1}
            />
          ))}
        </div>
      )}
    </section>
  );
};

/** Small tile for add-ons (no description): thumbnail, name and price. */
function CompactItem({ item, index }: { item: MenuItem; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, transform: "translateY(24px) scale(0.96)" }}
      whileInView={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.7, ease: EASE_OUT_EXPO, delay: (index % 4) * 0.06 }}
      className="glass-rim group flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-card p-2.5 transition-colors duration-300 hover:border-gold/40 md:gap-4 md:p-3"
    >
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl md:h-16 md:w-16">
        <img
          src={item.image || undefined}
          alt={item.image ? item.imageAlt : ""}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:rotate-3 group-hover:scale-110"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-display text-base leading-snug text-cream md:text-xl">
          {item.name}
        </h3>
        <p className="mt-0.5 flex items-baseline gap-1 font-display text-gold">
          <span className="text-lg leading-none">{item.price}</span>
          <span className="font-body text-[11px] text-muted-foreground">
            تومان
          </span>
        </p>
      </div>
    </motion.div>
  );
}

export type { MenuCardProps };
export default MenuSection;
