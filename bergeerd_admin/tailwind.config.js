/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#d2080b", dark: "#a90609", soft: "#fdeceb" },
        ink: "#1f1716",
        muted: "#75686a",
        line: "#ece5e3",
        canvas: "#f8f5f3",
      },
      fontFamily: {
        sans: ["Vazirmatn Variable", "sans-serif"],
        display: ["Rezvan", "Vazirmatn Variable", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgb(60 20 15 / 0.05)",
        lift: "0 14px 34px -10px rgb(60 20 15 / 0.35)",
        brand: "0 8px 20px -8px rgb(210 8 11 / 0.55)",
      },
    },
  },
  plugins: [],
};
