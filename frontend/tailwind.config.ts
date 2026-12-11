import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "#F8F7F4",
        cream: "#F8F7F4",
        ink: "#1C191B",
        mute: "#6D676E",
        muted: "#6D676E",
        plum: "#492D40",
        plum2: "#35202F",
        mauve: "#B6A1AE",
        lav: "#F0EAEE",
        lilac: "#F0EAEE",
        peach: "#F0EAEE",
        soft: "#B6A1AE",
        line: "#E7E2E5",
        film: "#141113",
        viewer: "#141113",
        statusOn: "#3F7D5A",
        statusOff: "#A33B3B",
      },
      fontFamily: {
        sans: [
          "Manrope",
          "-apple-system",
          "BlinkMacSystemFont",
          "system-ui",
          "sans-serif",
        ],
        serif: ["Newsreader", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
