import { useEffect, useState } from "react";
import { motion } from "motion/react";
import logo from "@/assets/LOGO-header.png";
import wordmark from "@/assets/LOGO-title.png";

interface LoaderProps {
  /** Called once the curtain has started lifting. */
  onDone: () => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/**
 * Branded intro: the mascot logo springs in on a glass disc with a light
 * sweep, the wordmark rises under it, then the red curtain lifts to reveal
 * the hero.
 */
const Loader = ({ onDone }: LoaderProps) => {
  const [lifting, setLifting] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lift = setTimeout(
      () => {
        setLifting(true);
        onDone();
      },
      reduced ? 200 : 1450,
    );
    const hide = setTimeout(() => setGone(true), reduced ? 300 : 2300);
    return () => {
      clearTimeout(lift);
      clearTimeout(hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (gone) return null;

  return (
    <motion.div
      role="status"
      aria-label="در حال بارگذاری"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-brand"
      initial={{ y: 0 }}
      animate={{ y: lifting ? "-100%" : 0 }}
      transition={{ duration: 0.85, ease: [0.76, 0, 0.24, 1] }}
      style={{
        borderBottomLeftRadius: lifting ? "50% 12vh" : 0,
        borderBottomRightRadius: lifting ? "50% 12vh" : 0,
        transition: "border-radius 0.6s ease",
      }}
    >
      <div aria-hidden="true" className="halftone pointer-events-none absolute inset-0 opacity-50" />

      <motion.div
        animate={{ opacity: lifting ? 0 : 1, y: lifting ? -40 : 0 }}
        transition={{ duration: 0.4 }}
        className="relative flex flex-col items-center"
      >
        {/* mascot on a glass disc */}
        <motion.div
          initial={{ scale: 0.3, opacity: 0, rotate: -20 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 170, damping: 12, delay: 0.1 }}
          className="glass grid h-40 w-40 place-items-center overflow-hidden rounded-full md:h-48 md:w-48"
        >
          <img
            src={logo}
            alt="برگرد"
            decoding="async"
            className="h-[78%] w-[78%] object-contain drop-shadow-[0_12px_18px_rgba(60,0,0,0.45)]"
          />
          <span
            aria-hidden="true"
            className="logo-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
        </motion.div>

        <div className="mt-6 overflow-hidden">
          <motion.img
            src={wordmark}
            alt="Bergeerd"
            decoding="async"
            initial={{ y: "110%" }}
            animate={{ y: "0%" }}
            transition={{ duration: 0.9, ease: EASE_OUT_EXPO, delay: 0.3 }}
            className="h-16 w-auto md:h-20"
          />
        </div>

        <div className="mt-6 h-0.5 w-40 overflow-hidden rounded-full bg-white/20">
          <motion.div
            className="h-full origin-right bg-white"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.25, ease: [0.65, 0, 0.35, 1] }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
};

export default Loader;
