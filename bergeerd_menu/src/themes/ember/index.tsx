import { MotionConfig } from "motion/react";
import type { Menu } from "@/core/types";
import { useIntro } from "@/lib/intro";
import Page from "./Page";

/**
 * The original design: dark, cinematic and motion-heavy. The hero's entrance
 * starts as the intro (index.html) lifts.
 */
const EmberTheme = ({ menu }: { menu: Menu }) => {
  const introDone = useIntro();

  return (
    <MotionConfig reducedMotion="user">
      <Page ready={introDone} menu={menu} />
    </MotionConfig>
  );
};

export default EmberTheme;
