// Formatação dos comentários clássicos: transforma o texto da fonte (um bloco corrido) em parágrafos legíveis.
// Funções puras, sem DOM (a ordem de carga está em index.html; veLinkRefs vem de refs.js e só é chamada ao desenhar).

// Versão que PRESERVA a estrutura: cada item do conteúdo vira um parágrafo e as quebras de linha da fonte ficam.
function flattenCommentaryRich(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map(item => {
    if (typeof item === "string") return item;
    if (item && typeof item === "object") {
      if (typeof item.text === "string") return item.text;
      if (Array.isArray(item.content)) return flattenCommentaryRich(item.content);
    }
    return "";
  }).filter(Boolean).join("\n\n");
}

// Título de tópico ("I. ", "II. ") e item numerado ("1. ") no começo de um parágrafo (Matthew Henry).
const COMM_ROMAN_RE = /^[IVX]{1,6}\.\s/;
const COMM_ITEM_RE = /^(?:[IVX]{1,6}|\d{1,2})\.\s/;

// Quebra parágrafos muito longos (um bloco só de 2.000 caracteres cansa) em grupos de frases de ~500 caracteres.
function splitBigCommentaryParagraph(p, trigger = 900, target = 520) {
  if (p.length <= trigger) return p;
  // 1) por frase (sem cortar depois de número: "As, 1. He has..."); 2) frase ainda longa demais (o Gill usa ; e :) -> por ; e :
  let pieces = p.split(/(?<=[^\d\s][.!?])\s+(?=[“"(A-ZÀ-Ý])/);
  pieces = [].concat(...pieces.map(x => x.length > target * 1.4 ? x.split(/(?<=[;:])\s+/) : [x]));
  const groups = [];
  let cur = "";
  pieces.forEach(sn => {
    if (cur && (cur + " " + sn).length > target) { groups.push(cur); cur = sn; }
    else cur = cur ? cur + " " + sn : sn;
  });
  if (cur) groups.push(cur);
  return groups.join("\n\n");
}

// Texto da fonte -> parágrafos separados por linha em branco. Uma quebra simples vira espaço, exceto antes de "I." / "1.".
function normalizeCommentaryText(raw) {
  let t = String(raw == null ? "" : raw).replace(/\r/g, "").replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n");
  t = t.replace(/\n(?!\n)(?=(?:[IVX]{1,6}|\d{1,2})\.\s)/g, "\n\n")   // "Aqui temos,\nI. Um privilégio" -> parágrafo novo
       .replace(/([^\n])\n(?!\n)/g, "$1 ")                             // quebra simples no meio de frase -> espaço
       .replace(/\n{3,}/g, "\n\n").trim();
  return t.split(/\n\n/).map(p => splitBigCommentaryParagraph(p.trim())).filter(Boolean).join("\n\n");
}

// Parágrafos -> HTML legível: tópicos em negrito e, no Gill ("texto do versículo,.... comentário"), o trecho comentado em destaque.
// Funciona também sobre a tradução, que mantém os mesmos parágrafos na mesma ordem.
function commentaryHtml(text, opts) {
  const lemma = !!(opts && opts.lemma);
  const paras = String(text || "").split(/\n{2,}/).map(x => x.trim()).filter(Boolean);
  return paras.map(p => {
    if (COMM_ROMAN_RE.test(p)) {                       // "I. O privilégio do cristão: texto..." -> só o título em negrito
      const num = p.match(COMM_ROMAN_RE)[0], rest = p.slice(num.length);
      const cut = rest.search(/[:.?!]\s/);
      const head = num + (cut > 0 && cut < 200 ? rest.slice(0, cut + 1) : "");
      return `<p class="pt-1"><strong class="text-slate-900 dark:text-white">${veLinkRefs(head)}</strong>${veLinkRefs(p.slice(head.length))}</p>`;
    }
    const m = lemma ? p.match(/^(.{3,260}?)\s*,?\.{3,4}(?:\s+(?=\S)|$)/) : null;
    if (m) {                                            // Gill: o trecho do versículo vira subtítulo
      const rest = p.slice(m[0].length);
      return `<p class="font-semibold text-amber-800 dark:text-amber-300 pt-1">${veLinkRefs(m[1])}</p>${rest ? `<p>${veLinkRefs(rest)}</p>` : ""}`;
    }
    return `<p${COMM_ITEM_RE.test(p) ? ' class="pl-2 border-l-2 border-amber-300 dark:border-amber-800"' : ""}>${veLinkRefs(p)}</p>`;
  }).join("");
}
