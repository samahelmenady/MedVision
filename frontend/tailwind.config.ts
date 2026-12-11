import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cream: "#F8F6F2",
        ink: "#251E24",
        mute: "#7A7079",
        plum: "#592849",
        plum2: "#4A2040",
        lilac: "#F3EBF1",
        peach: "#F5D8C9",
        soft: "#A67D9A",
        line: "#E8E3DD",
        viewer: "#1B1719",
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Text",
          "Inter",
          "system-ui",
          "sans-serif",
        ],
        serif: ["Fraunces", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
