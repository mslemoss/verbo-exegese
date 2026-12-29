// Sair da conta: envia o que falta e apaga do aparelho os dados da conta. Rode: node tests/logout.test.js
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "auth-gdocs.js"), "utf8");
const a = src.indexOf("function clearLocalUserData"), b = src.indexOf("// Botão principal do modal de conta");
assert.ok(a > 0 && b > a, "trecho de logout não encontrado em auth-gdocs.js");
const code = src.slice(a, b);
let passed = 0;
async function t(name, fn) {
  try { await fn(); console.log("  ok  " + name); passed++; }
  catch (e) { console.log("FALHOU " + name + "\n      " + e.message); process.exitCode = 1; }
}

function makeEnv({ syncOk = true, confirmAnswer = true } = {}) {
  const calls = [], store = { ve_user_drive_folder: "x" };
  const ctx = {
    console, Object, Array, Promise, clearTimeout,
    DRIVE_SERMONS: [{ id: "embutida-1", title: "Embutida" }],
    state: { studyNotes: { "1:1": { obs: "x" } }, verseMarks: { a: 1 }, illustrations: [{ id: "i" }], illusDeleted: { z: 1 }, customKeywords: ["k"], kwMap: { k: {} },
      sermons: [{ id: "embutida-1" }, { id: "usr-1", _dirty: false }], selectedSermonId: "usr-1" },
    authState: { token: "tok", user: { name: "A" } },
    driveFolderState: { folderId: "f", folderName: "n", files: [1], loading: true, error: "e", currentDoc: {} },
    syncTimer: 1, lastSyncAt: 5, lastSyncError: "e", syncFailures: 3,
    localStorage: { removeItem: k => { delete store[k]; calls.push("rm:" + k); } },
    waitForIdleSync: async () => { calls.push("waitIdle"); },
    syncAllUserDataToSheets: async () => syncOk,
    confirm: () => { calls.push("confirm"); return confirmAnswer; },
    clearSession: () => { calls.push("clearSession"); },
    persistNotes: () => calls.push("notes"), persistMarks: () => calls.push("marks"), persistIllustrations: () => calls.push("ill"),
    persistCustomKw: () => calls.push("kw"), persistSermons: () => calls.push("sermons"),
    rebuildKeywords: () => {}, renderSermons: () => {}, populateChurchFilter: () => {}, renderCustomKwChips: () => {}, loadChapter: () => calls.push("loadChapter"),
    renderAuthHeaderBadge: () => {}, renderAccountModal: () => {}, renderDriveFolderEmbed: () => {}, showToast: () => {}, logWarn: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(code + "\nthis.__f = { logoutUser, clearLocalUserData };", ctx);
  return { ctx, calls, store, ...ctx.__f };
}

(async () => {
  await t("com tudo enviado: sai e apaga os dados da conta do aparelho", async () => {
    const e = makeEnv();
    await e.logoutUser();
    const s = e.ctx.state;
    assert.strictEqual(JSON.stringify([s.studyNotes, s.verseMarks, s.illustrations, s.illusDeleted, s.customKeywords, s.kwMap]), JSON.stringify([{}, {}, [], {}, [], {}]));
    assert.strictEqual(JSON.stringify(s.sermons.map(x => x.id)), '["embutida-1"]');
    assert.strictEqual(e.ctx.driveFolderState.files.length, 0);
    assert.ok(!("ve_user_drive_folder" in e.store));
    assert.ok(e.calls.includes("clearSession") && !e.calls.includes("confirm"));
    assert.strictEqual(e.ctx.syncFailures, 0);
  });
  await t("envio falhou e o usuário desiste: nada é apagado", async () => {
    const e = makeEnv({ syncOk: false, confirmAnswer: false });
    await e.logoutUser();
    assert.ok(e.calls.includes("confirm") && !e.calls.includes("clearSession"));
    assert.strictEqual(Object.keys(e.ctx.state.studyNotes).length, 1);
  });
  await t("envio falhou e o usuário confirma: sai e apaga", async () => {
    const e = makeEnv({ syncOk: false, confirmAnswer: true });
    await e.logoutUser();
    assert.ok(e.calls.includes("clearSession"));
    assert.strictEqual(Object.keys(e.ctx.state.studyNotes).length, 0);
  });
  await t("pregação própria ainda não enviada também pede confirmação", async () => {
    const e = makeEnv({ confirmAnswer: false });
    e.ctx.state.sermons.push({ id: "usr-2", _dirty: true });
    await e.logoutUser();
    assert.ok(e.calls.includes("confirm") && !e.calls.includes("clearSession"));
  });
  await t("logout aguarda sincronização em andamento e limpa resíduos locais da conta (BE-13)", async () => {
    const e = makeEnv();
    await e.logoutUser();
    assert.ok(e.calls.includes("waitIdle"));
    assert.ok(e.calls.includes("rm:ve_lex_hist"));
    assert.ok(e.calls.includes("rm:ve_last_owner_email"));
    assert.ok(e.calls.includes("rm:ve_nav"));
  });
  console.log(passed + " verificações passaram.");
})();
