/** Configuração do Tailwind CSS 3.4 — gera css/tailwind.css (veja "Como regenerar o CSS" no README).
 *  A paleta abaixo SUBSTITUI amber, stone e slate: o app inteiro usa essas três famílias, então trocar os valores aqui
 *  muda as cores de todas as telas de uma vez.
 *    amber = cor da MARCA (verde-sálvia; o nome "amber" ficou por história, mas hoje é o verde)
 *    stone = papel e bordas (neutro claro)      slate = tinta e modo escuro (neutro)
 *  Avisos e alertas usam "yellow", "red" e "emerald" (não a cor da marca). */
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
        amber: { 50: "#F4F7F2", 100: "#E3ECDF", 200: "#C7D9C1", 300: "#A3BE9B", 400: "#7C9E73", 500: "#5F8157", 600: "#4F6B4A", 700: "#425C3C", 800: "#344A30", 900: "#2A3B27", 950: "#152016" },
        stone: { 50: "#F7F8F7", 100: "#EFF1EF", 200: "#E2E5E2", 300: "#CDD2CD", 400: "#A9B0A9", 500: "#7F877F", 600: "#5F665F", 700: "#474D47", 800: "#303430", 900: "#202320", 950: "#131513" },
        slate: { 50: "#F5F6F5", 100: "#EAECEA", 200: "#D5D9D5", 300: "#B7BDB7", 400: "#8E968E", 500: "#6C746C", 600: "#535A53", 700: "#3C423C", 800: "#282C28", 900: "#1B1E1B", 950: "#111311" },
      },
      borderRadius: { lg: "0.625rem", xl: "0.875rem", "2xl": "1.25rem" },
      boxShadow: {
        sm: "0 1px 2px rgba(20,30,20,.07), 0 1px 1px rgba(20,30,20,.04)",
        DEFAULT: "0 2px 6px rgba(20,30,20,.09), 0 1px 2px rgba(20,30,20,.05)",
        md: "0 6px 16px -2px rgba(20,30,20,.11), 0 2px 6px rgba(20,30,20,.05)",
        lg: "0 12px 28px -6px rgba(20,30,20,.17), 0 4px 10px rgba(20,30,20,.06)",
        xl: "0 18px 40px -10px rgba(20,30,20,.23)",
        "2xl": "0 24px 56px -12px rgba(10,18,10,.34)",
      },
    },
  },
};
