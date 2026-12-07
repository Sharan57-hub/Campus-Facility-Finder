/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172554",
        "ink-soft": "#17213c",
        brand: "#2563eb",
        muted: "#53627b",
        line: "#e3e9f2",
        canvas: "#f8fafc",
        "map-green": "#eef4ea",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        control: "9px",
        card: "14px",
      },
      boxShadow: {
        panel: "0 1px 3px rgb(23 37 84 / 0.06)",
      },
    },
  },
  plugins: [],
};
