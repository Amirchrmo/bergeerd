import { useSyncExternalStore } from "react";

/**
 * On a slow connection the menu's photos, still below the screen, would share
 * it with the hero's animation and delay that by seconds. So they wait until
 * the hero has what it needs, or the visitor scrolls towards them.
 */
let released = false;
const listeners = new Set<() => void>();

export function releasePhotos() {
  if (released) return;
  released = true;
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

/** True once menu photos may load. */
export const usePhotosReleased = () => useSyncExternalStore(subscribe, () => released);
