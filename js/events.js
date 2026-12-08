// Eventos da interface SEM código inline.
// Em vez de onclick="funcao(...)", os elementos levam data-click / data-change / data-input com uma lista de ações em JSON:
//   data-click='[["saveNoteField","obs","$:value"], ["$stop"]]'
// Um único ouvinte no documento lê essa lista e chama a função pelo nome. Assim a política de segurança (CSP) pode
// proibir script inline: mesmo que alguém consiga injetar HTML, não consegue executar código, só pedir funções do app
// pelo nome (e nunca funções nativas do navegador, como fetch ou open).
//
// Ações:    ["nomeDaFuncao", arg1, arg2, ...]   chama uma função do app
//           ["$stop"]                           impede que o clique suba para elementos de fora
//           ["$set", "state.campo", valor]      atribui um campo (só dentro de "state" e "lectionaryState")
//           ["$scroll", "id-do-elemento"]       rola a tela até o elemento
// Argumentos especiais (texto): "$:value" (valor do campo), "$:checked", "$:event", "$:this", "$:prevText"
//           (texto do elemento irmão anterior) e "$:val:ID" (valor do campo com esse id).

(function () {
  const BLOCKED = { "__proto__": 1, "constructor": 1, "prototype": 1 };

  function special(arg, el, ev) {
    if (typeof arg !== "string" || arg.indexOf("$:") !== 0) return arg;
    const k = arg.slice(2);
    if (k === "value") return el.value;
    if (k === "checked") return el.checked;
    if (k === "event") return ev;
    if (k === "this") return el;
    if (k === "prevText") return el.previousElementSibling ? el.previousElementSibling.textContent : "";
    if (k.indexOf("val:") === 0) { const t = document.getElementById(k.slice(4)); return t ? t.value : ""; }
    return arg;
  }

  function setPath(path, value) {
    const parts = String(path).split(".");
    let obj = parts[0] === "state" && typeof state !== "undefined" ? state
            : parts[0] === "lectionaryState" && typeof lectionaryState !== "undefined" ? lectionaryState : null;
    if (!obj || parts.some(p => BLOCKED[p])) { logWarn("atribuir " + path, "caminho não permitido"); return; }
    for (let i = 1; i < parts.length - 1; i++) { obj = obj[parts[i]]; if (!obj || typeof obj !== "object") return; }
    obj[parts[parts.length - 1]] = value;
  }

  // Só chama funções definidas pelos scripts do app (nunca as nativas do navegador).
  function appFunction(name) {
    const fn = window[name];
    return typeof fn === "function" && !(window.__nativeGlobals && window.__nativeGlobals.has(name)) ? fn : null;
  }

  function run(el, ev, attr) {
    let acts;
    try { acts = JSON.parse(el.getAttribute(attr)); } catch (e) { logWarn("ler " + attr, e); return false; }
    if (!Array.isArray(acts)) return false;
    let stopped = false;
    acts.forEach(a => {
      if (!Array.isArray(a) || typeof a[0] !== "string") return;
      const name = a[0];
      try {
        if (name === "$stop") { ev.stopPropagation(); stopped = true; }
        else if (name === "$set") setPath(a[1], special(a[2], el, ev));
        else if (name === "$scroll") { const t = document.getElementById(a[1]); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
        else {
          const fn = appFunction(name);
          if (fn) fn.apply(null, a.slice(1).map(x => special(x, el, ev)));
          else logWarn("chamar " + name, "função desconhecida");
        }
      } catch (e) { logWarn("executar " + name, e); }
    });
    return stopped;
  }

  function delegate(type, attr) {
    document.addEventListener(type, function (ev) {
      let el = ev.target && ev.target.closest ? ev.target.closest("[" + attr + "]") : null;
      while (el) {
        if (run(el, ev, attr)) break;                                  // "$stop": não sobe para os elementos de fora
        el = el.parentElement ? el.parentElement.closest("[" + attr + "]") : null;
      }
    });
  }

  delegate("click", "data-click");
  delegate("change", "data-change");
  delegate("input", "data-input");
})();
