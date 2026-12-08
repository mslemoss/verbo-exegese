/** Configuração do Tailwind CSS 3.4 — gera css/tailwind.css (veja "Como regenerar o CSS" no README).
 *  A paleta abaixo SUBSTITUI amber, stone e slate: o app inteiro usa essas três famílias, então trocar os valores aqui
 *  muda as cores de todas as telas de uma vez (amber = cor da marca, stone = papel e bordas, slate = tinta e modo escuro). */
module.exports = {
  darkMode: "class",
  content: ["./index.html", "./js/**/*.js", "./data/**/*.json"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        serif: ["Crimson Pro", "Georgia", "serif"],
      },
      colors: {
        amber: { 50: "#FDF8EE", 100: "#FAEDD0", 200: "#F4D9A1", 300: "#EBC06B", 400: "#DDA23D", 500: "#C8842A", 600: "#AD6A1E", 700: "#8F5318", 800: "#6F4116", 900: "#583616", 950: "#301B09" },
        stone: { 50: "#FAF7F2", 100: "#F3EEE6", 200: "#E8E1D6", 300: "#D6CCBD", 400: "#B3A794", 500: "#8C8070", 600: "#6B6153", 700: "#51493F", 800: "#38322B", 900: "#25211C", 950: "#171410" },
        slate: { 50: "#F6F4F1", 100: "#ECE8E2", 200: "#D8D2C9", 300: "#BDB5A9", 400: "#968E82", 500: "#766F64", 600: "#5A544B", 700: "#413C35", 800: "#2B2824", 900: "#1E1C19", 950: "#141311" },
      },
      borderRadius: { lg: "0.625rem", xl: "0.875rem", "2xl": "1.25rem" },
      boxShadow: {
        sm: "0 1px 2px rgba(60,40,10,.06), 0 1px 1px rgba(60,40,10,.04)",
        DEFAULT: "0 2px 6px rgba(60,40,10,.08), 0 1px 2px rgba(60,40,10,.05)",
        md: "0 6px 16px -2px rgba(60,40,10,.10), 0 2px 6px rgba(60,40,10,.05)",
        lg: "0 12px 28px -6px rgba(60,40,10,.16), 0 4px 10px rgba(60,40,10,.06)",
        xl: "0 18px 40px -10px rgba(60,40,10,.22)",
        "2xl": "0 24px 56px -12px rgba(40,25,5,.32)",
      },
    },
  },
};
