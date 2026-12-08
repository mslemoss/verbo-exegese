/** Configuração do Tailwind CSS 3.4 — gera css/tailwind.css (veja "Como regenerar o CSS" no README). */
module.exports = {
  darkMode: "class",
  content: ["./index.html", "./js/**/*.js", "./data/**/*.json"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        serif: ["Crimson Pro", "Georgia", "serif"],
      },
    },
  },
};
