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
        plum: "#523048",
        plum2: "#68445d",
        mauve: "#B6A1AE",
        rose: "#D8C4CF",
        lav: "#EDE4EB",
        lavender: "#EDE4EB",
        lilac: "#EDE4EB",
        peach: "#EDE4EB",
        soft: "#B6A1AE",
        line: "#E6DFE3",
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
      boxShadow: {
        shell: "0 20px 50px -24px rgba(28, 25, 27, 0.14), 0 4px 16px -6px rgba(73, 45, 64, 0.06)",
        card: "0 10px 30px -16px rgba(73, 45, 64, 0.10), 0 2px 8px -2px rgba(28, 25, 27, 0.04)",
        viewer: "0 24px 60px -24px rgba(20, 17, 19, 0.45), 0 6px 20px -8px rgba(73, 45, 64, 0.18)",
        plumGlow: "0 10px 24px -10px rgba(73, 45, 64, 0.42)",
      },
    },
  },
  plugins: [],
};

export default config;
