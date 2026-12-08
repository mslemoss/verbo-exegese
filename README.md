# Verbo & Exegese — Arquitetura Modular (GitHub Pages + PWA)

Projeto estático organizado em pastas limpas (sem necessidade de build/Node):

- `index.html` — Estrutura limpa da interface
- `css/styles.css` — Tema claro/escuro, marcação indutiva e layout Galaxy Z Fold
- `data/` — Bases em JSON (`books.json`, `cfbl1689.json`, `sermons.json`, `drive-library.json`, `word-theology.json`, `homiletics.json`)
- `js/` — Módulos separados (`data-loader.js`, `orig-lang.js`, `xrefs.js`, `versions.js`, `homiletics.js`, `app.js`)
- `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png` — Suporte completo a PWA instalável

## Como subir no GitHub Pages
1. Descompacte este ZIP no seu computador.
2. Envie **todas as pastas e arquivos** (`index.html`, `css/`, `data/`, `js/`, `sw.js`, `manifest.json`, ícones e `.nojekyll`) para a raiz do seu repositório no GitHub.
3. Aguarde 1–2 minutos e recarregue o site (`sw.js` v10 atualiza o cache automaticamente).


## Segurança (v22)
- `google-apps-script/Code.gs` — backend da planilha. **Siga as instruções no final do arquivo** para publicar (rodar `configurarSeguranca`, criar *nova versão* da implantação).
- O login usa token assinado; a senha nunca sai do aparelho (PBKDF2 no navegador + salt/pepper no servidor). Contas antigas migram sozinhas no primeiro login.
- Cadastro de novas pessoas fica **fechado** por padrão (propriedades `ALLOWED_EMAILS` / `REGISTRATION_OPEN` do script).
- Todo texto vindo de usuários ou de APIs externas passa por `esc()` / `sanitizeHtml()` (`js/security.js`) antes de ir para o HTML.
- A planilha deve ficar **privada** (só o dono). Nunca compartilhe por link.
