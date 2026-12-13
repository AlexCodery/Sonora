/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        sonora: {
          bg: "#0B0D0C",
          surface: "#151917",
          elevated: "#1E2421",
          border: "#2A312D",
          accent: "#4E9F68",
          lime: "#76B947",
          accentSoft: "#183322",
          text: "#F3F5F4",
          muted: "#9AA59F",
          subtle: "#66706B",
          danger: "#D96B6B",
        },
      },
    },
  },
  plugins: [],
};
