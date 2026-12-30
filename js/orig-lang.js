// ==================== ORIGINAL LANGUAGES (HEBREW & GREEK) ====================
function toHebrewNumeral(n) {
      const num = parseInt(n, 10);
      if (isNaN(num) || num <= 0) return String(n);
      const hundreds = ["","ק","ר","ש","ת"];
      const tens = ["","י","כ","ל","מ","נ","ס","ע","פ","צ"];
      const ones = ["","א","ב","ג","ד","ה","ו","ז","ח","ט"];
      let rem = num, out = "";
      if (rem >= 100) { out += hundreds[Math.floor(rem / 100)] || ""; rem %= 100; }
      if (rem === 15) return out + "טו";
      if (rem === 16) return out + "טז";
      if (rem >= 10) { out += tens[Math.floor(rem / 10)] || ""; rem %= 10; }
      if (rem > 0) out += ones[rem] || "";
      return out;
    }

    function transliterateHebrewWord(raw) {
      const cleaned = raw.replace(/[\u0591-\u05AF\u05BE\u05C0\u05C3]/g, "").trim();
      if (!cleaned) return "";
      const consonantsOnly = cleaned.replace(/[\u05B0-\u05C7]/g, "");
      if (consonantsOnly === "יהוה") return "Adonai";
      if (consonantsOnly === "ביהוה") return "BaAdonai";
      if (consonantsOnly === "ליהוה") return "LaAdonai";
      if (consonantsOnly === "ויהוה") return "VaAdonai";
      if (consonantsOnly === "מיהוה") return "MeAdonai";

      const consMap = {
        "א":"", "ב":"v", "ג":"g", "ד":"d", "ה":"h", "ו":"v", "ז":"z", "ח":"kh", "ט":"t",
        "י":"y", "כ":"kh", "ך":"kh", "ל":"l", "מ":"m", "ם":"m", "נ":"n", "ן":"n", "ס":"s",
        "ע":"", "פ":"f", "ף":"f", "צ":"ts", "ץ":"ts", "ק":"k", "ר":"r", "ש":"sh", "ת":"t"
      };
      const dageshMap = { "ב":"b", "כ":"k", "פ":"p" };
      const vowelMap = {
        "\u05B0":"e", "\u05B1":"e", "\u05B2":"a", "\u05B3":"o", "\u05B4":"i",
        "\u05B5":"e", "\u05B6":"e", "\u05B7":"a", "\u05B8":"a", "\u05B9":"o",
        "\u05BA":"o", "\u05BB":"u"
      };

      // Parse into clusters of base letter + marks
      const clusters = [];
      for (const ch of cleaned) {
        if (ch >= "\u05D0" && ch <= "\u05EA") {
          clusters.push({ c: ch, dagesh: false, shin: false, sin: false, vowel: "" });
        } else if (clusters.length) {
          const cur = clusters[clusters.length - 1];
          if (ch === "\u05BC") cur.dagesh = true;
          else if (ch === "\u05C1") cur.shin = true;
          else if (ch === "\u05C2") cur.sin = true;
          else if (vowelMap[ch] !== undefined) cur.vowel = ch;
        }
      }

      let out = "";
      for (let i = 0; i < clusters.length; i++) {
        const cl = clusters[i];
        const isLast = i === clusters.length - 1;
        // Mater lectionis: vav as o/u
        if (cl.c === "ו" && cl.vowel === "\u05B9" && i > 0) { out += "o"; continue; }
        if (cl.c === "ו" && cl.dagesh && !cl.vowel && i > 0) { out += "u"; continue; }
        // Silent final he / alef
        if (isLast && (cl.c === "ה" || cl.c === "א") && !cl.vowel && !cl.dagesh) continue;
        // Yod after hiriq/tsere
        if (cl.c === "י" && !cl.vowel && i > 0 && (clusters[i-1].vowel === "\u05B4" || clusters[i-1].vowel === "\u05B5")) {
          if (clusters[i-1].vowel === "\u05B5") out += "i";
          continue;
        }

        let letter = consMap[cl.c] !== undefined ? consMap[cl.c] : "";
        if (cl.c === "ש") letter = cl.sin ? "s" : "sh";
        else if (cl.dagesh && dageshMap[cl.c]) letter = dageshMap[cl.c];

        // Double consonant for dagesh forte (medial)
        if (cl.dagesh && i > 0 && !dageshMap[cl.c] && letter && letter.length === 1 && !["h","r"].includes(letter)) {
          if (clusters[i-1].vowel && clusters[i-1].vowel !== "\u05B0") letter = letter + letter;
        }

        let v = vowelMap[cl.vowel] || "";
        // Silent sheva at end or after short vowel without dagesh
        if (cl.vowel === "\u05B0" && (isLast || (i > 0 && i < clusters.length - 1 && clusters[i-1].vowel && clusters[i-1].vowel !== "\u05B0"))) {
          v = "";
        }
        out += letter + v;
      }
      out = out.replace(/([aeiou])\1+/g, "$1");
      if (!out) return "";
      return out.charAt(0).toUpperCase() + out.slice(1);
    }

    function transliterateGreekWord(raw) {
      const nfd = raw.normalize("NFD");
      const hasRough = /\u0314/.test(nfd);
      const base = nfd.replace(/[\u0300-\u036f.,;·:!?()\[\]«»"']/g, "").toLowerCase();
      if (!base) return "";
      const map = {
        "α":"a","β":"b","γ":"g","δ":"d","ε":"e","ζ":"z","η":"ē","θ":"th","ι":"i","κ":"k",
        "λ":"l","μ":"m","ν":"n","ξ":"x","ο":"o","π":"p","ρ":"r","σ":"s","ς":"s","τ":"t",
        "υ":"y","φ":"ph","χ":"ch","ψ":"ps","ω":"ō"
      };
      let out = hasRough ? "h" : "";
      for (let i = 0; i < base.length; i++) {
        const pair = base.slice(i, i + 2);
        if (pair === "ου") { out += "ou"; i++; continue; }
        if (pair === "αυ") { out += "au"; i++; continue; }
        if (pair === "ευ") { out += "eu"; i++; continue; }
        if (pair === "γγ") { out += "ng"; i++; continue; }
        if (pair === "γκ") { out += "nk"; i++; continue; }
        if (pair === "γξ") { out += "nx"; i++; continue; }
        if (pair === "γχ") { out += "nch"; i++; continue; }
        out += map[base[i]] || base[i];
      }
      return out.charAt(0).toUpperCase() + out.slice(1);
    }

    function parseOrigTokens(rawHtml, isHeb) {
      const preprocessed = (rawHtml || "")
        .replace(/<S>([^<]+)<\/S>/gi, "||S:$1||")
        .replace(/<m>([^<]+)<\/m>/gi, "||M:$1||");
      const text = stripHtml(preprocessed).replace(/[\u0591-\u05AF]/g, "").trim();
      return text.split(/\s+/).filter(Boolean).map(raw => {
        const strongMatch = raw.match(/\|\|S:([^|]+)\|\|/);
        const morphMatch = raw.match(/\|\|M:([^|]+)\|\|/);
        const word = raw.replace(/\|\|[SM]:[^|]+\|\|/g, "").replace(/[0-9]+[A-Z0-9-]+$/g, "").trim();
        const strong = strongMatch ? ((isHeb ? "H" : "G") + strongMatch[1].replace(/^[HG]/i, "")) : "";
        const morph = morphMatch ? morphMatch[1] : "";
        return { word, strong, morph };
      }).filter(t => t.word);
    }

    function decodeMorphPt(code) {
      const c = String(code || "").trim();
      if (!c) return "";
      const posMap = { N: "Substantivo", V: "Verbo", A: "Adjetivo", P: "Pronome", T: "Artigo", R: "Pronome relativo", D: "Advérbio", C: "Conjunção", I: "Interjeição", PREP: "Preposição" };
      const tenseMap = { P: "Presente", I: "Imperfeito", F: "Futuro", A: "Aoristo", X: "Perfeito", Y: "Mais-que-perfeito" };
      const voiceMap = { A: "Ativo", M: "Médio", P: "Passivo", E: "Médio/Passivo" };
      const moodMap = { I: "Indicativo", S: "Subjuntivo", O: "Optativo", M: "Imperativo", N: "Infinitivo", P: "Particípio" };
      const caseMap = { N: "Nominativo", G: "Genitivo", D: "Dativo", A: "Acusativo", V: "Vocativo" };
      const numMap = { S: "Singular", P: "Plural" };
      const genMap = { M: "Masculino", F: "Feminino", N: "Neutro" };
      const parts = c.split("-");
      const head = parts[0].toUpperCase();
      if (head === "V" && parts[1] && parts[1].length >= 3) {
        const tv = parts[1].toUpperCase();
        const out = [posMap.V, tenseMap[tv[0]], voiceMap[tv[1]], moodMap[tv[2]]].filter(Boolean);
        if (parts[2]) {
          const p2 = parts[2].toUpperCase();
          if (/^[123][SP]$/.test(p2)) out.push(`${p2[0]}ª pessoa`, numMap[p2[1]]);
          else if (/^[NGDAV][SP][MFN]$/.test(p2)) out.push(caseMap[p2[0]], numMap[p2[1]], genMap[p2[2]]);
        }
        return out.join(" · ");
      }
      if ((head === "N" || head === "A" || head === "T" || head === "P" || head === "R") && parts[1] && /^[NGDAV][SP][MFN]$/i.test(parts[1])) {
        const p1 = parts[1].toUpperCase();
        return [posMap[head], caseMap[p1[0]], numMap[p1[1]], genMap[p1[2]]].filter(Boolean).join(" · ");
      }
      return posMap[head] ? `${posMap[head]} (${c})` : c;
    }

    let activeOrigInspect = null;

    function inspectOrigWord(tok, translit, strong, morph, isHeb, rootKey) {
      activeOrigInspect = { tok, translit, strong, morph, isHeb: !!isHeb, rootKey: rootKey || strong || tok };
      const bar = document.getElementById("orig-instant-bar");
      if (!bar) {
        studyOriginalWord(strong || tok);
        return;
      }
      const morphPt = decodeMorphPt(morph);
      const isGlowing = state.highlightedRoot && state.highlightedRoot === activeOrigInspect.rootKey;
      bar.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span class="${isHeb ? "hebrew-text text-base" : "greek-text text-base"} font-bold text-slate-900 dark:text-white">${esc(tok)}</span>
              <span class="text-xs font-semibold text-amber-800 dark:text-amber-300">${esc(translit)}</span>
              ${strong ? `<span class="text-[11px] font-mono px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-bold">${esc(strong)}</span>` : ""}
            </div>
            <div class="text-[11px] text-slate-600 dark:text-slate-300 truncate">${morphPt ? esc(morphPt) : "Toque em Léxico Strong para ver a definição completa."}</div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            <button data-click="${act([["toggleHighlightRoot", String(activeOrigInspect.rootKey)]])}" class="ve-chip">${isGlowing ? "Tirar realce" : "Realçar raiz"}</button>
            <button data-click="${act([["studyOriginalWord", String(strong || tok)]])}" class="ve-chip">Estudo</button>
            ${strong ? `<button data-click="${act([["openLexicon", String(strong)]])}" class="ve-chip">Léxico Strong</button>` : ""}
            <button data-click="${act([["closeOrigInstantBar"]])}" class="ve-chip" aria-label="Fechar barra morfológica">✕</button>
          </div>
        </div>`;
      bar.classList.remove("hidden");
    }

    function closeOrigInstantBar() {
      activeOrigInspect = null;
      const bar = document.getElementById("orig-instant-bar");
      if (bar) { bar.classList.add("hidden"); bar.innerHTML = ""; }
    }

    function toggleHighlightRoot(rootKey) {
      state.highlightedRoot = state.highlightedRoot === rootKey ? "" : rootKey;
      renderScripture();
      if (activeOrigInspect) {
        inspectOrigWord(activeOrigInspect.tok, activeOrigInspect.translit, activeOrigInspect.strong, activeOrigInspect.morph, activeOrigInspect.isHeb, activeOrigInspect.rootKey);
      }
    }

    function renderOrigWords(rawText, isHeb, verseNum) {
      const tokens = parseOrigTokens(rawText, isHeb);
      const badge = isHeb
        ? `<span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded border border-stone-300 dark:border-slate-600 text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400 self-start mt-1 shrink-0">${toHebrewNumeral(verseNum)}</span>`
        : `<span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded border border-stone-300 dark:border-slate-600 text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400 self-start mt-1 shrink-0">${verseNum}</span>`;

      const wordStacks = tokens.map(t => {
        const tok = t.word;
        const translit = isHeb
          ? tok.split("־").map(part => transliterateHebrewWord(part)).filter(Boolean).join("-")
          : transliterateGreekWord(tok);
        const rootKey = t.strong || tok;
        const tip = [t.strong, decodeMorphPt(t.morph) || t.morph].filter(Boolean).join(" · ");
        const glow = state.highlightedRoot && state.highlightedRoot === rootKey ? " ve-root-glow" : "";
        return `<button type="button" title="${esc(tip || 'Clique para inspecionar morfologia e léxico')}" data-click="${act([["$stop"], ["inspectOrigWord", String(tok), String(translit), String(t.strong || ""), String(t.morph || ""), !!isHeb, String(rootKey)]])}" class="orig-word${glow} inline-flex flex-col items-center px-1.5 py-0.5 rounded-md hover:bg-amber-200/40 dark:hover:bg-amber-900/40 transition text-center">
          <span class="${isHeb ? "hebrew-text text-[1.22em]" : "greek-text text-[1.08em]"} leading-snug text-slate-900 dark:text-slate-100">${esc(tok)}</span>
          <span dir="ltr" class="font-sans text-[11px] leading-tight text-slate-500 dark:text-slate-400 mt-0.5 tracking-tight">${esc(translit)}</span>
        </button>`;
      }).join("");

      return `<div dir="${isHeb ? "rtl" : "ltr"}" class="flex flex-wrap items-start gap-x-2.5 gap-y-2 justify-start">${badge}${wordStacks}</div>`;
    }
    function getVerseMark(verseNum) {
      const key = `${state.bookId}:${state.chapter}:${verseNum}`;
      return state.verseMarks[key] || { color: "", symbols: [], note: "" };
    }

    function updateVerseMark(verseNum, updater) {
      const key = `${state.bookId}:${state.chapter}:${verseNum}`;
      const cur = state.verseMarks[key] ? { ...state.verseMarks[key], symbols: [...(state.verseMarks[key].symbols || [])] } : { color: "", symbols: [], note: "" };
      updater(cur);
      cur._ts = nowTs();
      state.verseMarks[key] = cur;
      persistMarks();
      scheduleCloudSync();
      renderScripture();
    }

    function toggleVerseMenu(verseNum) {
      state.activeVerseMenu = state.activeVerseMenu === verseNum ? null : verseNum;
      state.selectedVerseForComm = verseNum;
      renderScripture();
      renderSideVersionsPanel(verseNum);
      if (state.inductiveTab === "comm" || state.inductiveTab === "xref") renderInductivePanel();
      if (typeof renderFloatingVerseBar === "function") renderFloatingVerseBar(state.activeVerseMenu);
    }
