import { useEffect, useMemo } from "react";
import { motion } from "motion/react";
import { Flame } from "lucide-react";
import Hero from "@/themes/ember/components/Hero";
import IngredientMarquee from "@/themes/ember/components/IngredientMarquee";
import CategoryNav, { type CategoryNavEntry } from "@/themes/ember/components/CategoryNav";
import MenuSection, { slugify } from "@/themes/ember/components/MenuSection";
import MenuBackdrop from "@/themes/ember/components/MenuBackdrop";
import GameSection from "@/themes/ember/components/GameSection";
import LocationSection from "@/themes/ember/components/LocationSection";
import Footer from "@/themes/ember/components/Footer";
import { useScrollReveal } from "@/themes/ember/hooks/useScrollReveal";
import { parseBurgerRecipe } from "@/themes/ember/lib/burgerLayers";
import { initSmoothScroll } from "@/themes/ember/lib/smoothScroll";
import type { Menu } from "@/core/types";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/**
 * The page: Hero → ingredient marquee → sticky category nav + menu
 * sections → entertainment game → location → footer.
 */
const Page = ({ ready, menu }: { ready: boolean; menu: Menu }) => {
  const { contact, sections } = menu;
  useScrollReveal();
  useEffect(() => initSmoothScroll(), []);

  const visibleSections = useMemo(
    () =>
      sections
        .filter((section) => section.items.length > 0)
        .slice()
        .sort(
          (a, b) =>
            (a.order ?? Number.MAX_SAFE_INTEGER) -
            (b.order ?? Number.MAX_SAFE_INTEGER),
        ),
    [sections],
  );

  // The id must match what MenuSection renders.
  const navCategories: CategoryNavEntry[] = useMemo(
    () =>
      visibleSections.map((s) => ({
        id: `section-${slugify(s.title)}`,
        label: s.title,
      })),
    [visibleSections],
  );

  // Collect ingredient names for the marquee.
  const ingredients = useMemo(() => {
    const words = new Set<string>();
    for (const section of visibleSections) {
      for (const item of section.items) {
        parseBurgerRecipe(item.description)?.layers.forEach(
          (l) => l.label && words.add(l.label),
        );
      }
    }
    return [...words];
  }, [visibleSections]);

  return (
    <div className="grain relative min-h-screen bg-background">
      <Hero ready={ready} instagram={contact.instagram} />

      <CategoryNav categories={navCategories} />

      <IngredientMarquee words={ingredients} />

      {/* Menu */}
      <div className="relative">
        <MenuBackdrop />
        <main
          id="menu"
          className="container relative mx-auto scroll-mt-24 px-4 pb-16 pt-20 md:pb-24 md:pt-28"
        >
          <div className="mx-auto max-w-6xl">
            <div className="mb-4 flex flex-col items-center text-center">
              <motion.span
                initial={{ opacity: 0, transform: "translateY(16px)" }}
                whileInView={{ opacity: 1, transform: "translateY(0px)" }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
                className="glass mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-body text-xs text-white"
              >
                <Flame className="h-3.5 w-3.5" />
                منوی برگرد
              </motion.span>
              <motion.div
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                className="overflow-hidden pb-2"
              >
                <motion.h2
                  variants={{
                    hidden: { transform: "translateY(105%)" },
                    show: { transform: "translateY(0%)" },
                  }}
                  transition={{ duration: 1, ease: EASE_OUT_EXPO }}
                  className="font-display text-5xl text-white drop-shadow-[0_6px_20px_rgba(80,0,0,0.35)] md:text-8xl"
                >
                  چی <span className="text-ink">می‌خوای</span>؟
                </motion.h2>
              </motion.div>
              <motion.p
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.3 }}
                className="mt-3 max-w-md font-body text-sm leading-7 text-white/85 md:text-base"
              >
                روی عکس هر برگر بزن تا لایه‌هاش از هم باز بشن و ببینی توش چیه؛
                دوباره بزن تا جمع بشه.
              </motion.p>
            </div>

            {visibleSections.map((section) => (
              <MenuSection
                key={section.title}
                title={section.title}
                items={section.items}
              />
            ))}
          </div>
        </main>
      </div>

      {/* Entertainment */}
      <GameSection />

      {/* Location */}
      <LocationSection contact={contact} />

      <Footer contact={contact} />
    </div>
  );
};

export default Page;
