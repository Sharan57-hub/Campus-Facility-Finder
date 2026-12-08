/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#242529",
        "ink-soft": "#191A1E",
        brand: "#E87922",
        "brand-hover": "#D96B16",
        muted: "#6B7280",
        line: "#E5E7EB",
        canvas: "#F5F5F6",
        "map-green": "#EEF4EA",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        control: "9px",
        card: "14px",
      },
      boxShadow: {
        panel: "0 1px 3px rgb(25 26 30 / 0.06)",
      },
    },
  },
  plugins: [],
};
