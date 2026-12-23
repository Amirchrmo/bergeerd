import { isChristmas } from "@/seasonal/season";
import mascot from "./web/mascot.webp";
import mascotAnimated from "./web/mascot-animated.webp";
import mascotHat from "@/seasonal/christmas/mascot-hat.webp";
import mascotHatAnimated from "@/seasonal/christmas/mascot-hat-animated.webp";

/** The mascot logo; at Christmas it wears a Santa hat. */
export const LOGO = isChristmas ? mascotHat : mascot;
export const LOGO_ANIMATED = isChristmas ? mascotHatAnimated : mascotAnimated;
export { default as WORDMARK } from "./web/wordmark.webp";
