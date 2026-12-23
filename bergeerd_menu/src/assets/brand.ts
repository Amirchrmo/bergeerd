import { isChristmas } from "@/seasonal/season";
import mascot from "./web/mascot.webp";
import mascotSmall from "./web/mascot-small.webp?no-inline";
import mascotStill from "./web/mascot-still.webp?inline";
import mascotAnimated from "./web/mascot-animated.webp";
import mascotHat from "@/seasonal/christmas/mascot-hat.webp";
import mascotHatSmall from "@/seasonal/christmas/mascot-hat-small.webp?no-inline";
import mascotHatStill from "@/seasonal/christmas/mascot-hat-still.webp?inline";
import mascotHatAnimated from "@/seasonal/christmas/mascot-hat-animated.webp";

/** The mascot logo; at Christmas it wears a Santa hat. */
export const LOGO = isChristmas ? mascotHatSmall : mascotSmall;
/** For sizes above 400 px; several times the download. */
export const LOGO_LARGE = isChristmas ? mascotHat : mascot;
/** The waving mascot is over 250 KB: show its first frame, which is part of the script, until it is here. */
export const LOGO_ANIMATED = isChristmas ? mascotHatAnimated : mascotAnimated;
export const LOGO_STILL = isChristmas ? mascotHatStill : mascotStill;
export { default as WORDMARK } from "./web/wordmark.webp";
