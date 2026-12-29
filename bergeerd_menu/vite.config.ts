import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

/**
 * Puts the stylesheet after the intro in the page. In <head> it would hold back
 * the first paint; the intro has its own styles and does not need it. The app
 * still waits for it, because scripts wait for stylesheets above them.
 */
const stylesheetAfterIntro = (): Plugin => ({
  name: "stylesheet-after-intro",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      const link = html.match(/\n\s*<link rel="stylesheet"[^>]*href="\/assets\/[^>]*>/)?.[0];
      const root = '\n    <div id="root">';
      if (!link || !html.includes(root)) throw new Error("stylesheet-after-intro: index.html changed");
      return html.replace(link, "").replace(root, `\n    ${link.trim()}${root}`);
    },
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 3000,
  },
  plugins: [react(), stylesheetAfterIntro()],
  build: {
    // The small logo is part of the page, not a request: the CDN sends the
    // JavaScript before any image, and the intro would wait for it. The burger
    // layers stay out of the script; most visitors need only some of them.
    assetsInlineLimit: (file) =>
      /mascot-small\.webp$/.test(file) ? true : /\/layers\//.test(file) ? false : undefined,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
