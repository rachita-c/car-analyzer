import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // "Insurance company" friendly palette — calm navy + teal accents
        brand: {
          50: "#eef4fb",
          100: "#d6e5f4",
          200: "#adc9e8",
          500: "#2b5fa4",
          600: "#1f4a82",
          700: "#173867",
          900: "#0b1f3f",
        },
        accent: {
          500: "#14b8a6",
          600: "#0d9488",
        },
      },
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
