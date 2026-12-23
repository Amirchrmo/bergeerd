/**
 * The active seasonal theme, read from the data-season attribute on <html>
 * (index.html). Without the attribute the site is the original design.
 */
export const isChristmas = document.documentElement.dataset.season === "christmas";
