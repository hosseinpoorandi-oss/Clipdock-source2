/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope Variable"', '"Segoe UI Variable"', '"Segoe UI"', "system-ui", "sans-serif"],
      },
      colors: {
        ink: { 950: "#070914", 900: "#0A0D1A", 800: "#11152B", 700: "#1A1F3C", 600: "#262C52" },
        dusk: { violet: "#7C6CFF", rose: "#FF5FA2", teal: "#2DD4BF", amber: "#FBBF24" },
      },
      keyframes: {
        sheen: { "0%": { backgroundPosition: "200% 0" }, "100%": { backgroundPosition: "-200% 0" } },
        indeterminate: { "0%": { transform: "translateX(-100%)" }, "100%": { transform: "translateX(350%)" } },
        rise: { "0%": { opacity: "0", transform: "translateY(6px) scale(.98)" }, "100%": { opacity: "1", transform: "none" } },
      },
      animation: {
        sheen: "sheen 2.6s linear infinite",
        indeterminate: "indeterminate 1.4s ease-in-out infinite",
        rise: "rise .18s ease-out",
      },
    },
  },
  plugins: [],
};
