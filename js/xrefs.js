// ==================== CROSS-REFERENCES & RAINBOW ARCS ====================
const USFM_BY_BOOK_ID = {
      1:"GEN",2:"EXO",3:"LEV",4:"NUM",5:"DEU",6:"JOS",7:"JDG",8:"RUT",9:"1SA",10:"2SA",11:"1KI",12:"2KI",13:"1CH",14:"2CH",15:"EZR",16:"NEH",17:"EST",18:"JOB",19:"PSA",20:"PRO",21:"ECC",22:"SNG",23:"ISA",24:"JER",25:"LAM",26:"EZK",27:"DAN",28:"HOS",29:"JOL",30:"AMO",31:"OBA",32:"JON",33:"MIC",34:"NAM",35:"HAB",36:"ZEP",37:"HAG",38:"ZEC",39:"MAL",
      40:"MAT",41:"MRK",42:"LUK",43:"JHN",44:"ACT",45:"ROM",46:"1CO",47:"2CO",48:"GAL",49:"EPH",50:"PHP",51:"COL",52:"1TH",53:"2TH",54:"1TI",55:"2TI",56:"TIT",57:"PHM",58:"HEB",59:"JAS",60:"1PE",61:"2PE",62:"1JN",63:"2JN",64:"3JN",65:"JUD",66:"REV"
    };
    const BOOK_ID_BY_USFM = Object.fromEntries(Object.entries(USFM_BY_BOOK_ID).map(([k, v]) => [v, parseInt(k, 10)]));

    const GENRE_COLORS = {
      "Lei": "#f59e0b",
      "História": "#ea580c",
      "Poesia / Sabedoria": "#10b981",
      "Profetas Maiores": "#0ea5e9",
      "Profetas Menores": "#06b6d4",
      "Evangelhos": "#ef4444",
      "Atos": "#f97316",
      "Epístolas Paulinas": "#8b5cf6",
      "Epístolas Gerais": "#a855f7",
      "Apocalipse": "#ec4899"
    };

    const OFFLINE_XREFS = {
      "19:90": {
        1: [
          { bookId: 5, chapter: 33, verse: 27, score: 95 },
          { bookId: 19, chapter: 91, verse: 1, score: 88 },
          { bookId: 19, chapter: 71, verse: 3, score: 76 },
          { bookId: 23, chapter: 8, verse: 14, score: 62 },
          { bookId: 26, chapter: 11, verse: 16, score: 58 }
        ],
        2: [
          { bookId: 20, chapter: 8, verse: 25, score: 92 },
          { bookId: 19, chapter: 93, verse: 2, score: 86 },
          { bookId: 43, chapter: 1, verse: 1, score: 82 },
          { bookId: 54, chapter: 1, verse: 17, score: 78 },
          { bookId: 66, chapter: 1, verse: 8, score: 75 }
        ],
        3: [
          { bookId: 1, chapter: 3, verse: 19, score: 98 },
          { bookId: 21, chapter: 12, verse: 7, score: 85 },
          { bookId: 18, chapter: 34, verse: 15, score: 72 }
        ],
        4: [
          { bookId: 61, chapter: 3, verse: 8, score: 100 },
          { bookId: 19, chapter: 39, verse: 5, score: 65 }
        ],
        5: [
          { bookId: 23, chapter: 40, verse: 6, score: 94 },
          { bookId: 60, chapter: 1, verse: 24, score: 91 },
          { bookId: 59, chapter: 1, verse: 10, score: 84 },
          { bookId: 19, chapter: 103, verse: 15, score: 88 }
        ],
        6: [
          { bookId: 19, chapter: 103, verse: 16, score: 90 },
          { bookId: 23, chapter: 40, verse: 7, score: 88 },
          { bookId: 60, chapter: 1, verse: 24, score: 82 }
        ],
        12: [
          { bookId: 19, chapter: 39, verse: 4, score: 95 },
          { bookId: 49, chapter: 5, verse: 15, score: 86 },
          { bookId: 5, chapter: 32, verse: 29, score: 80 },
          { bookId: 59, chapter: 4, verse: 14, score: 74 }
        ]
      }
    };

    async function loadAvailableDatasetsCatalog() {
      try {
        const res = await fetch("https://bible.helloao.org/api/available_datasets.json");
        if (!res.ok) return;
        const data = await res.json();
        const list = data.datasets || data || [];
        if (Array.isArray(list)) {
          const xref = list.find(d => /cross/i.test(d.id || "") || /cross/i.test(d.name || ""));
          if (xref && xref.id) state.crossRefDatasetId = xref.id;
        }
      } catch (e) { logWarn("listar os conjuntos de referências cruzadas", e); }
    }

    const crossRefFailedAt = {};     // chave do capítulo -> instante da última falha de rede
    async function fetchChapterCrossRefs(bookId, chapter) {
      const key = `${bookId}:${chapter}`;
      if (state.crossRefCache[key]) return state.crossRefCache[key];
      const usfm = USFM_BY_BOOK_ID[bookId];
      if (!usfm) return {};
      if (crossRefFailedAt[key] && Date.now() - crossRefFailedAt[key] < 30000) return {};
      let netFailed = false;

      try {
        const res = await fetch(`https://bible.helloao.org/api/d/${encodeURIComponent(state.crossRefDatasetId)}/${usfm}/${chapter}.json`);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        const map = {};
        const items = (data.chapter && data.chapter.content) || data.content || data.verses || [];
        items.forEach(item => {
          const vNum = parseInt(item.verse ?? item.number, 10);
          if (isNaN(vNum)) return;
          const rawRefs = item.references || item.crossReferences || [];
          const parsed = rawRefs.map(r => {
            const bId = typeof r.book === "number" ? r.book : BOOK_ID_BY_USFM[String(r.book || "").toUpperCase()];
            if (!bId) return null;
            return {
              bookId: bId,
              chapter: parseInt(r.chapter, 10) || 1,
              verse: parseInt(r.verse, 10) || 1,
              endVerse: r.endVerse ? parseInt(r.endVerse, 10) : null,
              score: typeof r.score === "number" ? r.score : (typeof r.votes === "number" ? r.votes : 50)
            };
          }).filter(Boolean).sort((a, b) => b.score - a.score);
          if (parsed.length) map[vNum] = parsed;
        });
        if (Object.keys(map).length) {
          state.crossRefCache[key] = map;
          if (key === `${state.bookId}:${state.chapter}`) {
            renderScripture();
            if (state.inductiveTab === "xref") renderInductivePanel();
          }
          return map;
        }
      } catch (e) { netFailed = true; logWarn("buscar referências cruzadas", e); }

      if (OFFLINE_XREFS[key]) {
        state.crossRefCache[key] = OFFLINE_XREFS[key];
        if (key === `${state.bookId}:${state.chapter}`) {
          renderScripture();
          if (state.inductiveTab === "xref") renderInductivePanel();
        }
        return OFFLINE_XREFS[key];
      }
      // Capítulo realmente sem dados: guarda o vazio. Falha de rede: não guarda (tenta de novo, no máximo a cada 30 s).
      if (netFailed) crossRefFailedAt[key] = Date.now();
      else state.crossRefCache[key] = {};
      return {};
    }

    function openVerseCrossRefs(verseNum) {
      state.selectedVerseForComm = verseNum;
      setPanelExpanded(true, true);
      switchInductiveTab("xref");
      fetchChapterCrossRefs(state.bookId, state.chapter);
      renderScripture();
    }

    function setCrossRefFilter(flt) {
      state.crossRefFilter = flt;
      renderInductivePanel();
    }

    async function loadCrossRefPreview(bookId, chapter, verse) {
      const pKey = `${state.ptVersion}:${bookId}:${chapter}:${verse}`;
      if (state.crossRefPreviews[pKey]) return;
      state.crossRefPreviews[pKey] = { loading: true, text: "" };
      renderInductivePanel();
      try {
        const got = await veVerseTexts([state.ptVersion], bookId, chapter, verse);      // texto baixado no aparelho (NVI) ou da API, sem a mensagem de protesto
        const txt = got[state.ptVersion];
        state.crossRefPreviews[pKey] = { loading: false, text: txt ? stripHtml(txt) : "Texto indisponível." };
      } catch (e) {
        state.crossRefPreviews[pKey] = { loading: false, text: "Prévia online indisponível no momento." };
      }
      renderInductivePanel();
    }

    function getBookGenreBucket(b) {
      if (b.id <= 5) return "Lei";
      if (b.id <= 17) return "História";
      if (b.id <= 22) return "Poesia / Sabedoria";
      if (b.id <= 27) return "Profetas Maiores";
      if (b.id <= 39) return "Profetas Menores";
      if (b.id <= 43) return "Evangelhos";
      if (b.id === 44) return "Atos";
      if (b.id <= 57) return "Epístolas Paulinas";
      if (b.id <= 65) return "Epístolas Gerais";
      return "Apocalipse";
    }

    function renderCrossRefArcsSvg(sourceBookId, refs) {
      const W = 520, H = 170, padX = 16, baseY = 144;
      const span = W - padX * 2;
      const xForBook = (bid) => padX + ((bid - 0.5) / 66) * span;
      const srcX = xForBook(sourceBookId);

      // Draw 66-book colored baseline segments
      const segW = span / 66;
      const bars = BOOKS.map(b => {
        const x = padX + (b.id - 1) * segW;
        const col = GENRE_COLORS[getBookGenreBucket(b)] || "#94a3b8";
        const isSrc = b.id === sourceBookId;
        return `<rect x="${x.toFixed(1)}" y="${isSrc ? baseY - 3 : baseY}" width="${Math.max(2, segW - 0.8).toFixed(1)}" height="${isSrc ? 11 : 6}" rx="1.5" fill="${col}" opacity="${isSrc ? 1 : 0.72}"><title>${b.name}</title></rect>`;
      }).join("");

      const ntDividerX = padX + 39 * segW;

      // Draw rainbow arcs for each ref
      const arcs = refs.slice(0, 60).map(r => {
        const tgtBook = BOOKS.find(b => b.id === r.bookId);
        const tgtX = xForBook(r.bookId);
        const dist = Math.abs(tgtX - srcX);
        const radiusY = Math.max(18, Math.min(126, dist * 0.44 + 14));
        const midX = (srcX + tgtX) / 2;
        const ctrlY = Math.max(8, baseY - radiusY * 1.45);
        const col = tgtBook ? (GENRE_COLORS[getBookGenreBucket(tgtBook)] || "#5F8157") : "#5F8157";
        const strokeW = r.score >= 80 ? 2.1 : (r.score >= 40 ? 1.4 : 0.9);
        const isDarkArc = document.documentElement.classList.contains("dark");
        const opacity = r.score >= 80 ? (isDarkArc ? 0.85 : 0.92) : (isDarkArc ? 0.52 : 0.65);
        return `<path d="M ${srcX.toFixed(1)} ${baseY} Q ${midX.toFixed(1)} ${ctrlY.toFixed(1)} ${tgtX.toFixed(1)} ${baseY}" fill="none" stroke="${col}" stroke-width="${strokeW}" stroke-opacity="${opacity}"><title>${tgtBook ? tgtBook.name : ''} ${r.chapter}:${r.verse}</title></path>`;
      }).join("");

      const isDark = document.documentElement.classList.contains("dark");
      const labelFill = isDark ? "#94a3b8" : "#64748b";
      const accentFill = isDark ? "#8DB083" : "#425C3C";
      const dividerStroke = isDark ? "#94a3b8" : "#cbd5e1";

      return `
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto block rounded-lg bg-[#FAF8F5] dark:bg-slate-950/95 border border-stone-200 dark:border-slate-800 p-1 transition-colors">
          ${arcs}
          <line x1="${ntDividerX.toFixed(1)}" y1="${baseY - 8}" x2="${ntDividerX.toFixed(1)}" y2="${baseY + 12}" stroke="${dividerStroke}" stroke-dasharray="2 2" stroke-width="1" />
          ${bars}
          <circle cx="${srcX.toFixed(1)}" cy="${baseY + 3}" r="4.5" fill="#ffffff" stroke="#5F8157" stroke-width="2" />
          <text x="${padX}" y="${H - 4}" fill="${labelFill}" font-size="9" font-family="Inter, sans-serif">Gênesis (AT)</text>
          <text x="${ntDividerX.toFixed(1)}" y="${H - 4}" fill="${accentFill}" font-size="9" font-weight="700" text-anchor="middle" font-family="Inter, sans-serif">AT | NT</text>
          <text x="${W - padX}" y="${H - 4}" fill="${labelFill}" font-size="9" text-anchor="end" font-family="Inter, sans-serif">Apocalipse (NT)</text>
        </svg>
      `;
    }

    function downloadCrossRefCard(verseNum) {
      const book = BOOKS.find(b => b.id === state.bookId);
      const vObj = state.versesPrimary.find(v => v.verse === verseNum);
      if (!book || !vObj) return;
      const vText = stripHtml(vObj.text);
      const refs = (state.crossRefCache[`${state.bookId}:${state.chapter}`] || {})[verseNum] || [];

      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");

      const isDark = document.documentElement.classList.contains("dark");
      const grad = ctx.createLinearGradient(0, 0, 0, 1350);
      if (isDark) {
        grad.addColorStop(0, "#0f172a");
        grad.addColorStop(1, "#1e1b18");
      } else {
        grad.addColorStop(0, "#FAF8F5");
        grad.addColorStop(1, "#F3EFE6");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);

      // Subtle amber accent bar
      ctx.fillStyle = "#5F8157";
      ctx.fillRect(88, 96, 84, 6);

      // Reference title
      ctx.fillStyle = isDark ? "#A9C9A0" : "#425C3C";
      ctx.font = "700 42px Inter, sans-serif";
      ctx.fillText(`${book.name} ${state.chapter}:${verseNum} (${state.ptVersion})`, 88, 165);

      // Wrapped verse text
      ctx.fillStyle = isDark ? "#f8fafc" : "#1e293b";
      ctx.font = "400 46px Georgia, serif";
      const words = vText.split(/\s+/);
      let line = "", y = 260, maxW = 904, lineH = 66;
      for (const w of words) {
        const test = line ? line + " " + w : w;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, 88, y);
          line = w;
          y += lineH;
          if (y > 760) { line += "..."; break; }
        } else line = test;
      }
      if (line && y <= 820) ctx.fillText(line, 88, y);

      // Draw Rainbow Cross-Reference Arcs at the bottom
      const padX = 88, baseY = 1170, span = 1080 - padX * 2;
      const segW = span / 66;
      const xFor = (bid) => padX + ((bid - 0.5) / 66) * span;
      const srcX = xFor(state.bookId);

      refs.slice(0, 80).forEach(r => {
        const tb = BOOKS.find(b => b.id === r.bookId);
        const tx = xFor(r.bookId);
        const dist = Math.abs(tx - srcX);
        const rY = Math.max(40, Math.min(300, dist * 0.42 + 30));
        ctx.beginPath();
        ctx.moveTo(srcX, baseY);
        ctx.quadraticCurveTo((srcX + tx) / 2, baseY - rY * 1.4, tx, baseY);
        ctx.strokeStyle = tb ? (GENRE_COLORS[getBookGenreBucket(tb)] || "#f59e0b") : "#f59e0b";
        ctx.globalAlpha = r.score >= 70 ? 0.85 : 0.45;
        ctx.lineWidth = r.score >= 70 ? 3.5 : 2;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      BOOKS.forEach(b => {
        const x = padX + (b.id - 1) * segW;
        ctx.fillStyle = GENRE_COLORS[getBookGenreBucket(b)] || "#94a3b8";
        ctx.fillRect(x, b.id === state.bookId ? baseY - 6 : baseY, Math.max(4, segW - 2), b.id === state.bookId ? 20 : 12);
      });

      ctx.fillStyle = isDark ? "#94a3b8" : "#475569";
      ctx.font = "500 24px Inter, sans-serif";
      ctx.fillText(`${refs.length} referências cruzadas na Escritura • Verbo & Exegese`, 88, 1255);
      ctx.fillStyle = isDark ? "#64748b" : "#64748b";
      ctx.font = "400 20px Inter, sans-serif";
      ctx.fillText("Dados de referências: OpenBible.info (CC BY 4.0) • Scriptura Scripturam interpretat", 88, 1295);

      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `verbo_exegese_${book.abbr}_${state.chapter}_${verseNum}.png`;
      a.click();
      showToast("Cartão com arcos de referências baixado!");
    }
