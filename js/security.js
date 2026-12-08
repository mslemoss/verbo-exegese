// ==================== SEGURANÇA: escape de HTML, URLs seguras e sanitização ====================
// Carregue este arquivo ANTES dos demais. Regra de ouro: todo dado que não é texto fixo do código
// (notas, pregações, nomes de arquivos, respostas de APIs externas) passa por esc() antes de ir para innerHTML.
// Guarda os nomes nativos do navegador ANTES de qualquer script do app carregar: js/events.js só chama funções
// que não estejam nesta lista (ou seja, só as do app).
window.__nativeGlobals = new Set(Object.getOwnPropertyNames(window));

(function () {
  const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };

  // ---- Falhas silenciosas viram avisos no console (e, quando afetam dados do usuário, um aviso na tela) ----
  window.logWarn = function (what, err) {
    try { console.warn("[verbo] falha ao " + what + ":", err && err.message ? err.message : err); } catch (e) { /* console indisponível */ }
  };
  let lastStorageToast = 0;
  window.warnStorage = function (what, err) {
    window.logWarn("guardar " + what + " no navegador", err);
    const now = Date.now();
    if (now - lastStorageToast < 30000) return;           // no máximo um aviso a cada 30 s
    lastStorageToast = now;
    if (typeof showToast === "function") showToast("Não foi possível guardar " + what + " neste navegador (armazenamento cheio ou bloqueado). Exporte um backup.");
  };

  // Texto -> HTML seguro (serve para conteúdo de tag e para valor de atributo).
  window.esc = function (v) {
    return String(v == null ? "" : v).replace(/[&<>"'`]/g, function (c) { return MAP[c]; });
  };

  // Lista de ações para data-click/data-change/data-input (veja js/events.js): vira texto seguro para atributo HTML.
  window.act = function (list) { return window.esc(JSON.stringify(list)); };

  // URL só com http(s) (ou outros protocolos permitidos). Devolve "" se for perigosa (javascript:, data:...).
  window.safeUrl = function (u, allowed) {
    allowed = allowed || ["http:", "https:"];
    try {
      const x = new URL(String(u || ""), location.href);
      return allowed.indexOf(x.protocol) >= 0 ? x.href : "";
    } catch (e) { return ""; }
  };

  // Argumento de função dentro de data-click="${act([["fn", String(valor)]])}": vira string JS entre aspas, já escapada.
  window.jsArg = function (v) { return window.esc(JSON.stringify(String(v == null ? "" : v))); };

  // HTML de terceiros (APIs de bíblia/dicionário/comentários): mantém só formatação simples.
  const DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, SVG: 1, MATH: 1, TEMPLATE: 1, NOSCRIPT: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, IMG: 1, VIDEO: 1, AUDIO: 1 };
  const KEEP = { B: 1, I: 1, EM: 1, STRONG: 1, U: 1, BR: 1, SUP: 1, SUB: 1, P: 1, SPAN: 1, SMALL: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, A: 1 };

  function clean(src, dst) {
    src.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1 || DROP[n.tagName]) return;
      if (KEEP[n.tagName]) {
        const el = document.createElement(n.tagName.toLowerCase());
        if (n.tagName === "A") {
          const h = window.safeUrl(n.getAttribute("href"));
          if (h) { el.setAttribute("href", h); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener noreferrer"); }
        }
        clean(n, el);
        dst.appendChild(el);
      } else {
        clean(n, dst); // tag desconhecida: descarta a tag e mantém o texto
      }
    });
  }

  window.sanitizeHtml = function (html) {
    const doc = new DOMParser().parseFromString(String(html == null ? "" : html), "text/html"); // não executa scripts
    const box = document.createElement("div");
    clean(doc.body, box);
    return box.innerHTML;
  };
})();
