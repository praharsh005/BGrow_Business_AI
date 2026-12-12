/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#FF5A1F",
          hover: "#EA580C",
          soft: "rgba(255, 90, 31, 0.12)",
        },
        obsidian: {
          950: "#09090B",
          900: "#111114",
          850: "#16161A",
          800: "#18181B",
          700: "#232329",
          600: "#2E2E36",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      boxShadow: {
        "brand-sm":
          "0 0 0 1px rgba(255, 90, 31, 0.35), 0 8px 24px -8px rgba(255, 90, 31, 0.25)",
        "brand-glow": "0 0 32px -6px rgba(255, 90, 31, 0.30)",
      },
    },
  },
  plugins: [],
};
