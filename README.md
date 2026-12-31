# Verbo & Exegese — Arquitetura Modular (GitHub Pages + PWA)

Projeto estático sem dependências em runtime e sem build obrigatório (o Node só é necessário para rodar `npm test` ou regenerar o CSS do Tailwind):

- `index.html` — Estrutura da interface e carga ordenada dos scripts
- `css/tailwind.css` — CSS do Tailwind pré-compilado (gerado; não edite à mão). Entrada: `css/tailwind.input.css`; configuração: `tailwind.config.js`
- `css/theme.css` — Variáveis de tema claro/escuro e componentes `.ve-*`
- `css/styles.css` — Marcação indutiva e layout responsivo (incluindo Galaxy Z Fold)
- `fonts/` — Fonte `OpenDyslexic` hospedada localmente (licença OFL incluída)
- `js/vendor/` — `lucide.min.js` e `leaflet.js` servidos localmente (sem CDN de scripts)
- `data/` — 20 bases em JSON (livros, contexto, confissões, lecionário, kalendar, liturgia, hinários, harmonias, atlas, tópicos, estruturas literárias etc.)
- `js/` — 51 módulos separados em escopo global compartilhado
- `google-apps-script/Code.gs` — Backend opcional na planilha do Google (`BACKEND_VERSION = 6`)
- `tests/` — 23 suítes de verificação executadas com `npm test` (e no CI em `.github/workflows/ci.yml`)
- `LICENSE`, `THIRD_PARTY_NOTICES.md` — Licença MIT do código próprio e créditos das bibliotecas/serviços de terceiros
- `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `.nojekyll` — Suporte completo a PWA instalável

## Publicação (GitHub Pages)
O repositório publica automaticamente no GitHub Pages a partir da branch `main`, **somente depois que o CI (`npm test`) passar** (`.github/workflows/ci.yml`). Sempre que alterar qualquer arquivo em `js/` ou `css/`, aumente juntos o número `?v=N` no `index.html` e o `CACHE_NAME` em `sw.js` (`verbo-exegese-vN`). A suíte `npm test` verifica esse sincronismo.

## Melhorias da v66
- **Painel de Administração e aprovação de novos usuários** (`google-apps-script/Code.gs` v6, `js/auth-gdocs.js`): quando o cadastro está fechado, quem tentar criar conta envia automaticamente uma **solicitação de acesso** (`status: pending`, sem token). O administrador gerencia solicitações (**Aprovar / Recusar**), pré-libera e-mails (`ALLOWED_EMAILS`), bloqueia/reativa contas e alterna o modo aberto/fechado direto em **Conta → Painel de Administração**.
- **Instalação no iPhone/iPad** (`js/navigation.js`): o botão **Instalar** agora exibe o passo a passo exato do Safari (*Compartilhar ↑ → Adicionar à Tela de Início*).

## Melhorias da v65
- **Formatação editorial dos comentários offline** (`js/local-commentaries.js`): limpeza automática de aspas quebradas de PDF/OCR (`―...‖`, `—...||` → `“...”`), hifenizações de fim de linha (`\u00AD`, `dou-\ntrina`), números de página soltos e cabeçalhos correntes, com reflow fluido em blocos (títulos, citações bíblicas em blockquote, selos `v. X` e parágrafos corridos) tanto no painel quanto no leitor em tela cheia e na cópia de página — sem precisar reimportar os JSONs.

## Melhorias da v64
- **Legendas indutivas sincronizadas** (`index.html`, `css/theme.css`, `js/reader.js`): os chips de `#bible-legend-panel` agora exibem exatamente os mesmos símbolos/micro-glífos (`.ve-kw-emoji` / `.ve-kw-glyph`) e estilos de sublinhado do modo ativo (**Sutil**, **Micro-glífos** ou **Clássico**) e respeitam o interruptor **Símbolos nas palavras**.
- **Comentários offline sincronizados com a passagem** (`js/local-commentaries.js`, `js/inductive-panel.js`): ao abrir **Painel de estudo → Comentários**, o app detecta automaticamente apenas o trecho referente ao capítulo e versículo selecionados (ignorando páginas de sumário/índice), exibe o recorte inline com seletor de volumes (incluindo obras multi-livro Histórico-Culturais como Walton AT e Keener NT) e permite abrir **só o trecho** ou expandir para o **livro inteiro** com um toque.

## Melhorias da v63
- **Biblioteca offline de comentários em texto completo (JSON/GZ no IndexedDB)** (`js/local-commentaries.js`, `index.html`, `js/inductive-panel.js`, `js/reformed.js`): novo banco IndexedDB dedicado (`verbo-exegese-comentarios-texto`, separado da RAM inicial), importação múltipla de pacotes `.json` ou `.json.gz` no **Centro de Dados**, leitor nativo com tema/fonte do app, salto direto para o capítulo da passagem aberta, referências bíblicas clicáveis e busca sem acento dentro de um volume ou em todos os volumes importados.

## Melhorias da v62
- **Correção de empilhamento (`z-index`) dos modais** (`css/theme.css`): `#pdf-reader-modal`, `#doc-text-modal` e demais modais agora usam `z-index: 65` (e `#ve-ref-pop` usa `70`), garantindo que o leitor de comentários/PDFs e artigos abram **por cima** do Painel de estudo (`55`) e dos Ajustes de leitura (`60`), permanecendo abaixo do `#toast` (`80`).

## Melhorias da v61 (Onda 3 — Harmonia dos Evangelhos, Estúdio de EBD & Projeção de Culto)
- **Harmonia dos Evangelhos & Paralelos AT → NT** (`data/harmonies.json`, `js/harmony.js`): comparação lado a lado dos 16 principais episódios sinóticos, da paixão e de citações AT → NT usando `veRefText()` e destaque automático de diferenças textuais (`computeDiffHighlight`).
- **Estúdio de EBD & Pequeno Grupo** (`js/group-study.js`): editor de roteiros com modo **Líder** vs. **Participante**, importação direta do capítulo estudado, geração opcional de perguntas via Gemini BYOK, cópia para WhatsApp, impressão limpa e **link portátil `#study=`** em Base64 URL-safe (carregado automaticamente ao abrir).
- **Projeção de Culto em Tela Dupla** (`js/projector.js`): controle de slides (boas-vindas, leitura bíblica, estrofes de hinos importadas e pontos do sermão) com **Blackout**, ajuste de fonte, projeção de versículo ao vivo e janela secundária limpa via DOM direto + `BroadcastChannel("ve-projector")` (100% compatível com CSP `script-src 'self'`).

## Melhorias da v60 (Onda 2 — Memorização Ativa SRS, Diário de Oração Escriturístico & Revisor Homilético)
- **Memorização Ativa (SRS / SM-2)** (`js/memory.js`): baralho salvo offline (`ve_memory_deck` via `bigGet`/`bigSet`), três modos de treino (**Lacunas**, **Iniciais** e **Recitação livre**), agendamento espaçado SM-2 (*De novo / Difícil / Bom / Fácil*), exportação/importação JSON e botão **Memorizar** direto na barra flutuante do versículo.
- **Diário de Oração Escriturístico** (`js/prayer.js`): motivos vinculados às Escrituras (`ve_prayers` via `bigGet`/`bigSet`), rodízio diário em 5 categorias (*Pessoal, Família, Igreja, Amigos, Missões*), **Momento de Oração** em tela cheia, registro de respostas e cópia segura para WhatsApp (motivos privados e respondidos nunca entram).
- **Revisor Homilético** (`js/sermon-review.js`): contagem de palavras e tempo estimado (ppm configurável), validação de referências bíblicas contra `BOOKS` (sinalizando capítulos fora do intervalo como `Rm 17:1`), checklist homilético e revisão opcional via Gemini BYOK (`callGeminiWithFallback`).
- **Integração**: novos atalhos na **Mesa de Hoje**, menu lateral, barra `Hoje`, `Ctrl+K`, editor da barra inferior (sem alterar `BNAV_DEFAULT`) e ação **Revisar Sermão** no acervo de pregações.

## Melhorias da v59 (Onda 1 — Design Editorial, Organização & Dossiê do Domingo)
- **4 superfícies editoriais + entrelinha + indutivo sutil** (`js/theme-boot.js`, `css/theme.css`, `index.html`): **Papel**, **Pergaminho (Sépia)**, **Noite (Ardósia)** e **OLED Púlpito** (`#000000`), entrelinha ajustável (`1.62` / `1.82` / `2.02`), medida tipográfica de `64ch` e estilo indutivo **Sutil** (padrão), **Micro-glífos** (`✦ → ▸ ◇ ◷ ⌖ !`) ou **Clássico**.
- **Leitor Dual-Mode & Barra Flutuante (Zero Layout Shift)** (`js/reader.js`, `js/orig-lang.js`): modo **Bíblia de Leitura** em parágrafos reais com capitular e grifos preservados; no modo **Estudo**, tocar no versículo abre a barra flutuante compacta (cores, nota, símbolos, comentários, `+ Faixa`, cartão PNG, copiar, pregação e versões) sem empurrar o texto. Contexto histórico e legenda iniciam recolhidos.
- **5 Pilares, Centro de Dados, Pílula de Retorno & `Ctrl+K` com setas** (`js/navigation.js`, `js/command-palette.js`, `index.html`): barra superior de 5 pilares (*Hoje · Estudar · Pregar & Culto · Biblioteca · Dados*) com sub-abas contextuais, **Centro de Dados** separado do menu `Aa`, pílula `← Voltar para Livro C:V` preservando rolagem, e setas `↑/↓` na paleta `Ctrl+K`.
- **Painel em 3 Modos, Dossiê do Domingo & Mesa de Hoje Bento** (`js/inductive-panel.js`, `js/sermons.js`, `js/liturgy.js`, `js/pulpit.js`, `js/home.js`): agrupamento *Indutivo · Exegese · Sermão*, filtro rápido de fontes em Comentários, compilador unificado (`Ideia Central + Phrasing + O/I/A + notas`), vínculo real **Pregação ↔ Liturgia ↔ Modo Púlpito (aba Ordem do Culto)** e nova **Mesa de Hoje** assimétrica.

## Melhorias da v58
- **Correção de paginação / overflow horizontal no celular** (`js/reader.js`, `index.html`, `css/theme.css`, `css/tailwind.css`): barra de ações do versículo agora usa `flex-wrap`, modal **Compartilhar & Cartão Visual** recebeu grade `2×2` no celular, `break-words` e `overflow-x-hidden`, `html, body` receberam `overflow-x: clip` (preservando cabeçalhos `sticky`), `#share-card-canvas` ganhou `max-width: 100%`, e `css/tailwind.css` foi regenerado para incluir as classes das versões `v53`–`v58`.

## Melhorias da v57
- **Síntese editável por cláusula no Fluxo e no Esboço gerado** (`js/phrasing.js`): as sínteses do Gemini (ex.: *"Afirmação central sobre o bem divino"*) agora são campos editáveis em cada bloco (sem fechar o teclado no celular), são preservadas ao mudar rótulo ou recuo, e entram automaticamente no **Esboço gerado** e no envio para pregação (enquanto placeholders automáticos como `Conectivo "mas"` não poluem o esboço).
- **5 novos rótulos de análise do discurso**: `Progressão / Série`, `Explicação / Síntese`, `Promessa / Garantia`, `Comparação` e `Tempo` (além dos 10 originais).

## Melhorias da v56
- **Autodetecção de modelo Gemini + fallback contra HTTP 404** (`js/phrasing.js`, `index.html`): remove IDs fixos legados (`gemini-2.5-*`, bloqueados pelo Google para chaves novas), consulta automaticamente `/v1beta/models` com a chave do usuário, escolhe o modelo Flash estável mais recente (ou Flash-Lite no modo econômico), migra escolhas antigas salvas no aparelho e faz fallback automático em caso de `HTTP 404`.

## Melhorias da v55
- **Feedback visível e correções no Fluxo / Gemini** (`css/theme.css`, `js/inductive-panel.js`, `js/phrasing.js`, `index.html`): `#toast` acima das gavetas (`z-index: 80`), re-renderização forçada mesmo com campo numérico focado, faixa de status/erro inline no Fluxo, botão **Destravar editados**, botão **Testar** chave Gemini nos Ajustes de leitura, `responseSchema` estrito (ignorando blocos `thought: true`), quebra refinada para passagens como João 1 (`por intermédio de`, `a fim de`, `, e `) e leitura de JSON embrulhado em chaves em português.

## Melhorias da v54
- **Fluxo / Phrasing com motor linguístico offline aprimorado** (`js/phrasing.js`): detecta os 10 rótulos lógicos em português — incluindo **Modo** (expressões modais e gerúndio inicial), **Resultado** (`de modo que`, `de sorte que`), **Exortação** (imperativos como `rogo-vos`, `não vos conformeis`), **Propósito** (`para que`, `a fim de que`, `para + verbo`), **Base / Motivo**, **Contraste**, **Conclusão** e **Condição** — com pista textual (`Auto`) de cada detecção.
- **Proteção de edições manuais**: qualquer ajuste no rótulo ou recuo marca a cláusula como `Editado`, e o botão **Reclassificar (offline)** (ou o Gemini) só atualiza cláusulas não editadas manualmente.
- **IA opcional por usuário (BYOK — Gemini)** (`js/phrasing.js`, `index.html`, `sw.js`): cada pessoa pode cadastrar sua própria chave gratuita do Google AI Studio em **Ajustes de leitura → IA pessoal (Gemini — opcional)**. A chave fica salva **apenas** no `localStorage` do aparelho (nunca vai para a planilha nem gasta tokens do dono do site). Também há o botão **Copiar prompt** para usar sem chave no Gemini/ChatGPT web.

## Melhorias da v53
- **Mesa de Hoje** (`js/home.js`): painel inicial reunindo retomada de estudo, plano de leitura / Kalendar, pregação em destaque (atalho para Modo Púlpito), Versículo do Dia e cartão semanal do Catecismo de Heidelberg.
- **Paleta Rápida `Ctrl+K` / `Cmd+K`** (`js/command-palette.js`): navegação instantânea por passagens (tolerante a abreviações), histórico recente (`ve_recent_refs`), Strong (`G26`), hinários (`hcc 72`), confissões (`1689`), pregações e ações.
- **Leitura Limpa (Foco), Áudio TTS, Faixa Multi-versículo e Cartão PNG / WhatsApp** (`js/share.js`): modo leitura sem ruído visual, leitura em voz alta via Web Speech API, seleção contígua/múltipla de versículos e geração offline de cartões em Canvas (3 paletas, formato quadrado ou story) com cópia/download e texto pronto para WhatsApp.
- **Diagramação Visual / Phrasing** (`js/phrasing.js`): nova aba no painel indutivo estilo BibleArc para quebrar cláusulas por conectivos, indentar (níveis 0–3), rotular funções lógicas, gerar esboço numerado e enviar direto para uma pregação. Persistido dentro de `studyNotes` (sincroniza automaticamente com o backend v5).
- **Modo Púlpito** (`js/pulpit.js`): modal em tela cheia com Screen Wake Lock API, cronômetro regressivo, modo palco, ajuste de fonte (`A−`/`A+`), seções marcáveis e referências clicáveis abrindo no painel lateral.
- **Caderno Central de Estudos** (`js/notebook.js`): mapa de calor clicável dos 66 livros, busca/filtros sem perda de foco agregando notas, phrasing e marcações, e exportação em Markdown.
- **Morfologia Instantânea (Originais)** (`js/orig-lang.js`): `decodeMorphPt()` traduz códigos morfológicos para português, barra de inspeção instantânea com destaque de raiz (`ve-root-glow`) e atalho para o léxico Strong.
- **Sidebar agrupada**: navegação organizada em *Leitura & Estudo*, *Pregação & Culto* e *Biblioteca & Referência*. Não exige atualização do `google-apps-script/Code.gs`.


## Segurança (v22)
- `google-apps-script/Code.gs` — backend da planilha. **Siga as instruções no final do arquivo** para publicar (rodar `configurarSeguranca`, criar *nova versão* da implantação).
- O login usa token assinado; a senha nunca sai do aparelho (PBKDF2 no navegador + salt/pepper no servidor). Contas antigas migram sozinhas no primeiro login.
- Cadastro de novas pessoas fica **fechado** por padrão (propriedades `ALLOWED_EMAILS` / `REGISTRATION_OPEN` do script).
- Todo texto vindo de usuários ou de APIs externas passa por `esc()` / `sanitizeHtml()` (`js/security.js`) antes de ir para o HTML.
- **Sem código inline**: a política de segurança (CSP) só aceita scripts do próprio site (`script-src 'self'`). Os botões usam `data-click` / `data-change` / `data-input` com uma lista de ações em JSON, lida por um único ouvinte (`js/events.js`) que só chama funções do app, nunca funções nativas do navegador. Ao criar HTML em JS, use `data-click="${act([["funcao", arg]])}"` (veja o comentário no topo de `events.js`); `onclick=` não funciona mais.
- A planilha deve ficar **privada** (só o dono). Nunca compartilhe por link.

## Como regenerar o CSS (Tailwind)
Só é preciso quando você adicionar ou trocar classes do Tailwind no `index.html` ou nos arquivos de `js/`. Na pasta do projeto:

```
npx tailwindcss@3.4.17 -c tailwind.config.js -i css/tailwind.input.css -o css/tailwind.css --minify
```

Depois suba o `css/tailwind.css` atualizado junto com as mudanças. Classes montadas por concatenação (ex.: `"bg-" + cor`) não são detectadas: escreva a classe completa no código.

## Visual e componentes
- **Cores, bordas e sombras** ficam em `tailwind.config.js`: a família `amber` é a cor da marca (hoje um verde-sálvia; o nome `amber` ficou por história), `stone` é o papel e as bordas, `slate` é a tinta e o modo escuro (neutros). Avisos e erros usam `yellow` e `red`, não a cor da marca. As mesmas cores aparecem como variáveis `--ve-*` no começo de `css/theme.css`, nos ícones do app (`icon-192.png`, `icon-512.png`) e em `theme_color` do `manifest.json`. Trocar os valores ali muda o app inteiro (depois, regenere o CSS).
- **`css/theme.css`** é escrito à mão (não precisa regenerar) e tem os componentes: `.ve-btn`, `.ve-icon-btn`, `.ve-pill`, `.ve-chip`, `.ve-switch` (interruptor), `.ve-seg`, `.ve-tab`, a barra inferior `.ve-bottomnav`, a gaveta de ajustes `#reading-settings` e a gaveta do painel de estudo `#panel-col`. As variáveis `--ve-*` têm a versão clara e a escura.
- Interruptores e botões liga/desliga são estilizados pelo atributo (`aria-checked` ou `aria-pressed`), não por classes: o JS só chama `setSwitch(id, ligado)`.
- **Tema** (claro, escuro, automático): `js/theme-boot.js` roda no `<head>` e aplica o tema antes de a página aparecer, sem piscar branco. `setTheme()` em `navigation.js` troca e guarda a escolha.
- **Celular:** barra de navegação inferior (Bíblia, Pregações, Busca, Biblioteca, Mais); o painel de estudo sobe de baixo como gaveta. **Computador:** o mesmo painel abre na lateral direita.
- Ao criar componentes que combinam `.ve-*` com `hidden` ou `sm:inline`, o `display` dos componentes usa `:where()` (especificidade zero), então as classes do Tailwind continuam mandando.

## Ferramentas de estudo (v32)
- **Guia da Passagem** (`js/guide.js`): uma tela com tudo sobre o capítulo aberto (texto, contexto, estrutura literária, referências cruzadas, confissões, comentários, artigos, pregações, tópicos, lugares, linha do tempo e suas notas).
- **Planos de leitura** (`js/plans.js`): planos gerados a partir da lista de capítulos; o progresso fica no aparelho (`ve_reading_plans`, IndexedDB) e **não** é sincronizado com a planilha.
- **Tópicos bíblicos** (`js/topics.js`, `data/topics.json`): índice temático com passagens lidas no app, "Copiar" e "Pregação".
- **Atlas e linha do tempo** (`js/atlas.js`, `data/places.json`, `data/timeline.json`): mapa com a biblioteca Leaflet (`js/vendor/leaflet.js`, carregada só ao abrir o mapa) sobre os mapas do OpenStreetMap (por isso `img-src` libera `tile.openstreetmap.org`); sem internet o mapa fica em branco e a lista de lugares continua. Coordenadas e datas são aproximadas (cronologia conservadora).
- **Copiar com referência / levar para pregação**: botões na barra de ação do versículo (`js/tools-common.js`).
- Funções comuns em `js/tools-common.js` (`veLoadJson`, `veOpenRef`, `veRefText`...). Os dados são curados à mão (não vêm de download), então vale revisar passagens e coordenadas ao usar em estudo sério.

## Estudo da palavra e pesquisa (v33)
- **Léxico** (`js/lexicon.js`): consulta por número de Strong (G26, H2617), palavra em inglês ou no original, nos dicionários BDB/Thayer, Strong's e Gesenius (API da Bolls). Os números de Strong dentro das definições são clicáveis; "Ver usos no texto original" abre a Busca Global em SBLGNT/WLC.
- **Busca global** (`js/search.js`): por sentido (busca semântica da Bolls), palavra exata ou texto idêntico; filtro AT/NT; total de resultados; "Carregar mais"; destaque dos termos; "Copiar lista". A busca anterior é cancelada ao digitar uma nova e as páginas ficam em cache.
- **Referências clicáveis** (`js/refs.js`): "Jo 3:16", "Romanos 8.28-30", "1 Co 13" (e nomes em inglês) viram botões nas pregações, comentários traduzidos e artigos; abre uma janelinha com o texto, "Abrir no leitor", "Copiar", "Pregação" e "Guia do capítulo". Abreviações que também são palavras ("Os", "Is", "Na"...) só valem com versículo.
- **Versículo do dia** (`get-random-verse`): fixo durante o dia (localStorage `ve_votd`), com botão "Outro".
- **Chamadas em lote**: a comparação de versões e o painel lateral usam uma única requisição `get-parallel-verses` (com reserva de uma por versão); os tópicos buscam todas as passagens em paralelo. O POST `get-verses` não funciona a partir do navegador (a Bolls recusa o pré-voo), por isso não é usado.

## Fonte para dislexia (v34)
- Em **Ajustes de leitura → Fonte** dá para escolher entre **Padrão** e **OpenDyslexic**. A escolha vale para o app inteiro (hebraico e grego mantêm suas fontes) e é aplicada antes da página aparecer, sem piscar.
- Fica salva no aparelho (`ve_prefs`) e, com login, na planilha (aba Blobs, chave `prefs`; a mais recente vence). **Requer publicar o Code.gs novo (versão 4)**; com o script antigo a escolha continua valendo só no aparelho.
- A fonte (`fonts/`, licença OFL incluída) é hospedada no próprio site, baixada só quando alguém a usa e guardada pelo service worker para funcionar offline depois.

## Leitura do dia: Kalendar (v44)

- Em **Lecionário → Leituras do Dia**, a leitura do dia agora vem do plano bienal **Kalendar** (Ano I, 26/11/2026 a 24/11/2027, de Daniel de Lima Vieira, lecionario.com): um trecho e um salmo por dia, que mudam todo dia. Domingos e festas trazem as quatro leituras. O app guarda só datas e referências (`data/kalendar.json`), sem o texto do livro; cada trecho abre o texto bíblico na versão escolhida.
- As leituras do Lecionário IECLB (culto) continuam a um toque: “Ver as leituras do Lecionário IECLB”. Fora do período do Kalendar a tela mostra só o IECLB.
- A tela acompanha a virada do dia: se o app ficou aberto de ontem para hoje, ela passa para o novo dia.

## Abertura mais rápida (v43)

- `data-loader.js` carrega no início só o necessário para o 1º capítulo. Confissões, Concílio e lecionário (`LAZY_DATASETS`) vêm em segundo plano logo após o capítulo aparecer (`preloadLazyDatasets`) ou quando a aba é aberta (`whenDataset`); as telas se redesenham quando os dados chegam.
- A lista de versões da Bolls (`fetchBollsLanguages`) não bloqueia mais a abertura do capítulo.

## Barra de baixo personalizável (v42)

- No celular, em **Ajustes de leitura (Aa) → Barra de baixo**, a pessoa escolhe até 4 telas para a barra inferior, a ordem delas, e pode restaurar o padrão. O botão “Mais” continua abrindo o menu completo. A escolha fica só no aparelho (`ve_bnav`). Código em `js/bottomnav.js`.

## Letras dos hinos (v40/v41)

- v41: o índice agora tem os títulos oficiais do HCC (1–613) e leituras responsivas aparecem como texto corrido (tipo `t`) no leitor. O arquivo `hcc-letras.json` é gerado a partir do PDF do HCC e importado do mesmo jeito que o do CC.

- **As letras não vão para o site** (direitos autorais; o repositório é público). Cada pessoa **importa** o seu arquivo em *Liturgia → Importar letras (JSON)*; ele fica só no aparelho (IndexedDB) e é preciso importar uma vez em cada aparelho.
- **Formato do arquivo** (serve para CC e HCC): `{ "versao": 1, "hinario": "CC", "hinos": { "30": { "t": "Título", "a": [["Letra", "..."], ["Música", "..."]], "e": [["v", ["linha", "linha"]], ["c", ["estribilho"]]] } } }`, onde `v` = estrofe, `c` = estribilho e `f` = final. O app só aceita texto puro nesse formato.
- **Leitor:** toque num hino para abrir a letra com estrofes numeradas, estribilho destacado, autores, tamanho da letra (A−/A+), “Repetir estribilho”, copiar e passar para o hino anterior/seguinte (setas do teclado também). A busca passa a achar hinos por trechos da letra.
- O índice público (`data/hymns.json`) agora usa os títulos da Coletânea Cantor Cristão e, quando há, a primeira linha em um terceiro campo.

## Liturgia e hinários (v39)

- **Busca de hinos no celular:** o campo de busca não é mais recriado a cada letra (era isso que fechava o teclado). Há um campo só para o **número** (teclado numérico) e a busca de texto aceita “hcc 72”, “cc126”, título ou assunto, sem acento.
- **Hinários completos em `data/hymns.json`:** HCC (nº 1 a 613; 441 com título, os demais são leituras responsivas sem título no índice online) e Cantor Cristão (1 a 581, todos). Fonte: hymnary.org (HPCC1991, CC1971) e Wikisource (CC 1-141). Só número e título/primeira linha, **sem letras** (direitos autorais). Os títulos vêm de índices não revisados e podem ter erros de grafia: edite o JSON, é uma lista simples `[número, "título"]`.
- **Liturgia pela passagem:** o texto do capítulo é lido em busca de 19 temas (`data/liturgy.json`, com chamado à adoração, confissão, certeza do perdão e bênção de cada tema). Os temas sugeridos aparecem em destaque e dá para trocar a passagem na própria aba.
- **Hinos ideais:** para cada tema, os hinos das faixas do assunto nos dois hinários, com preferência aos que repetem palavras da passagem. O boletim traz um hino para cada momento (adoração, resposta, preparação, consagração, final), sem repetir.

## Comentários clássicos e revisão de lógica (v37-v38)

- **Comentários clássicos legíveis:** o texto de John Gill e Matthew Henry agora vem em parágrafos curtos (`js/commentary-format.js`). No Gill, a palavra do versículo comentada vira um subtítulo; no Henry, os tópicos numerados (I., II., 1., 2.) viram títulos e itens. A tradução para o português mantém os parágrafos. A tradução antiga em cache é descartada uma vez (formato novo).
- **Correções de lógica:** troca rápida de capítulo (resposta antiga não sobrescreve a nova); capítulo anterior no Guia ao mudar de livro; formulário de pregação (visibilidade herdada da última pregação, livro inferido errado, Doc duplicado a cada salvamento); caches que guardavam falhas (referências cruzadas, versões lado a lado, estudo de palavras); referências de livros de um capítulo (“Jd 24”); medidas bíblicas com palavras acentuadas (ômer, seá); service worker não guarda mais respostas do Apps Script (relógio/versão); cópia de emergência do IndexedDB não sobrescreve dados novos; Banco offline mais rápido (lê a versão uma vez); lecionário (calendário preso em um ano, “ano automático”, texto da passagem ao trocar de versão) e 6 correções de dados (Conversão de Paulo, Quinta da Paixão, Anunciação etc.).
- **Sair da conta (v38):** antes de sair o app envia tudo à planilha e, se algo não foi enviado, pergunta. Depois apaga do aparelho notas, marcações, ilustrações, palavras-chave, pregações próprias e a pasta do Drive, para a próxima conta não herdar nada. Fonte, tema, plano de leitura e lecionário ficam.
- **Code.gs:** `appendRow_` agora aumenta a planilha além de 1000 linhas. **Requer republicar o Code.gs.**

## Lecionário (v36)
- O lecionário agora é o **Lecionário Comum Revisado da IECLB** (aprovado no XXV Concílio da Igreja, 2006; Oikos, 2007), extraído do PDF oficial para `data/lectionary.json`: 101 celebrações (54 domingos, 13 festas, 25 festas menores, 7 datas comemorativas e 2 especiais), cada uma com **Anos A, B e C** (AT, Salmo, Epístola e Evangelho), **aclamação ao Evangelho**, **antífonas** por ano e **cor litúrgica**. Domingo de Ramos (Liturgia de Ramos + Paixão), Ascensão e Vigília Pascal (13 leituras com cantos) têm tratamento próprio. Antes (v35) o app usava uma leitura contínua inventada; ela foi removida.
- As **datas são calculadas**: Páscoa, Advento, domingos por faixa de datas (Epifania e Tempo comum, "Próprio N"), Transfiguração, Trindade e a regra do domingo de 24 a 28 de maio. O ano A/B/C segue o Advento (Advento de 2007 = Ano A; Advento de 2026 = Ano B). Em dia comum, vale o **próximo domingo**; festas e datas comemorativas aparecem ao lado do domingo ("Também neste dia").
- Telas: **Leituras do Dia** (botões *Texto* — mostra o texto na versão escolhida — e *Ler*, alternativas "ou", aclamação, antífonas, diário e envio ao Google Docs), **Calendário Litúrgico** (todo o ano litúrgico, navegável, com filtro de festas menores) e **Índice de Passagens** (digite "Lc 15" ou "Isaías": mostra onde e em que ano a passagem é lida).
- As referências seguem a notação do lecionário (`Is 2.1-5`; parênteses = versículos opcionais). Cada passagem do JSON foi conferida contra o índice remissivo do PDF e contra os livros/capítulos do app.
- Teste: `tests/lectionary.test.js` (estrutura do JSON, 850+ passagens válidas, datas conhecidas, todo domingo de 2025–2036 com celebração e sem repetição no ano, Evangelhos diferentes em domingos seguidos, índice).

## Organização do JavaScript
Os scripts são clássicos e compartilham o escopo global; a **ordem** em `index.html` importa:
`theme-boot.js` (no `<head>`) → `security.js` → `storage.js` → `events.js` → dados e utilitários → `auth-gdocs.js` → `state.js` (estado e persistência) → `sync.js` (mesclagem e envio automático) → `init.js` → `reader.js` → `commentary.js` → `wordstudy.js` → `inductive-panel.js` → `reformed.js` → `sermons.js` → `search.js` → `navigation.js` (o último; define `window.onload = initApp`).
**Cache:** todo `js/` e `css/` do `index.html` leva `?v=N`, e `N` precisa ser igual ao número de `CACHE_NAME` em `sw.js`. Ao mudar qualquer arquivo, aumente os dois juntos (o teste confere). O service worker busca sempre revalidando e só usa o cache sem internet.
**Armazenamento:** notas, marcações, ilustrações e comentários grandes ficam no IndexedDB (`js/storage.js`, leitura síncrona por `bigGet` e gravação por `bigSet`), com migração automática do `localStorage` e retorno a ele se o navegador bloquear o IndexedDB.
Falhas silenciosas usam `logWarn()` (console) e `warnStorage()` (aviso na tela quando o navegador não consegue guardar os dados).

## Sincronização entre aparelhos
- Cada nota e marcação guarda a data da última edição (`_ts`). Ao sincronizar, o servidor junta o que já estava na planilha com o que o aparelho enviou, **item por item**: vence a edição mais recente e nada é apagado por sobrescrita.
- O envio é automático (cerca de 8 segundos depois de editar, ao sair da aba e ao abrir o app) e o botão "Sincronizar" continua funcionando.
- Ilustrações apagadas ficam registradas (`illusDeleted`) para não voltarem por outro aparelho.
- As palavras-chave personalizadas também sincronizam item por item (`kwMap`, com marca de remoção).
- Pregações: se a mesma pregação for editada em dois aparelhos, a versão que chegou depois vira uma **"(cópia de conflito)"** em vez de sobrescrever a outra. Nada se perde; você apaga a cópia que não quiser.
- O botão no topo mostra o estado: **Sincronizado**, **Pendente**, **Sincronizando…**, **Sem conexão** ou um aviso de erro (clique para tentar de novo). Se mostrar **Atualizar script**, o `Code.gs` publicado é mais antigo que o do site: cole a versão nova e crie *nova versão* da implantação. Versão do backend: `ping` (`?action=ping`) responde `version`.
- A regra de mesclagem existe em dois lugares (`js/sync.js` e `google-apps-script/Code.gs`); `tests/merge-parity.test.js` garante que são iguais.

## Backup da planilha
No Apps Script, rode `ativarBackupSemanal()` uma vez. Toda segunda-feira, por volta das 3h, a planilha é copiada para a pasta "Verbo & Exegese — Backups da planilha" do seu Drive e as 8 cópias mais novas são mantidas. As cópias têm os mesmos dados da planilha: **não compartilhe a pasta**. Para restaurar, veja o item 9 das instruções no fim do `Code.gs`.

## Testes
```
npm test
```
Roda, sem instalar nada (inclui `tests/tools.test.js`, que valida os dados dos planos, tópicos, lugares e linha do tempo): verificações do site (sintaxe, scripts e arquivos referenciados, ações `data-click` apontando para funções existentes, nenhum código inline, nenhum `catch` vazio, sem CDN, `?v=` igual ao cache), a paridade da mesclagem navegador/servidor, os testes do backend (`Code.gs`) em um Apps Script simulado e o service worker. O GitHub roda o mesmo a cada push (`.github/workflows/ci.yml`).

## Melhorias da v45

- **Onde você parou:** ao recarregar, o app volta para a mesma aba, livro, capítulo e versões (`ve_nav`, no aparelho).
- **Versões do versículo:** botão ao lado das setas de capítulo (telas a partir de 540 px, como o Z Fold aberto) oculta ou mostra a coluna lateral.
- **Léxico:** "Traduzir para o português" em cada verbete (MyMemory, com cache no aparelho em IndexedDB).

## Melhorias da v52

- **Telas próprias no menu lateral (e na barra inferior do celular):** **Teologia Sistemática** e **Hinários (HCC & CC)** saíram de dentro de outras telas e agora têm acesso direto no menu lateral (`#view-systheo` e `#view-hymnals`).
- **Gerador de Liturgia interativo (`js/liturgy.js`):** 5 momentos fixos do culto (Adoração, Resposta, Preparação para a Palavra, Consagração e Hino Final), cada um com sugestões rápidas da passagem, seletor modal em todo HCC/CC, opção de cântico livre ou omitir o momento (com numeração contínua no boletim), campos de versículos e cabeçalho opcional (igreja, data e pregador/dirigente) e opção para anexar as letras dos hinos escolhidos (quando importadas em JSON).

## Melhorias da v48–v51

- **Biblioteca do Drive privada (JSON local):** os links para volumes de comentários e dicionários do Google Drive não ficam mais no repositório público (`data/drive-library.json` está vazio e os links fixos do *Colin Brown* saíram de `js/inductive-panel.js`). Em **Ajustes de leitura → Comentários e Dicionários (JSON)**, cada pessoa importa o seu próprio arquivo `.json`, guardado só no aparelho (IndexedDB).
- **Teologia Sistemática (JSON local):** nova sub-aba dedicada em **Teologia & Biblioteca → Teologia Sistemática**, alimentada por importação local `.json` em **Ajustes de leitura** (`js/systheo.js`).
- **NVI removida:** removida das listas de versões, do acervo embutido e do download externo (`bible-edge`). O filtro de segurança contra textos bloqueados devolvidos por APIs continua ativo.
- **CI → GitHub Pages:** o workflow `.github/workflows/ci.yml` executa `npm test` antes de publicar o site (`build_type: workflow`).
- **Backend v5 e sincronização:** allowlist do Drive reforçada (bloqueia pastas privadas/backup), erro explícito em blob corrompido (`CORRUPT`), leitura única da aba `Blobs` em `save_user_data`, `ping` e `fetch_ligonier` sem abrir a planilha, merge determinístico/comutativo (`mergeMaps_`, `mergeIllus_`, `mergePrefs_`), limpeza local ao trocar/encerrar conta e espera pela sincronização em andamento no logout. *(Requer colar o novo `Code.gs` e criar Nova versão no Apps Script.)*
- **Frontend, offline e acessibilidade:** cache duplo no service worker (`verbo-exegese-v51` + `verbo-exegese-runtime-v1`, sem duplicar Bíblias grandes da Bolls), foco/teclado preservados nos filtros e no painel indutivo, escapes e `safeUrl()` unificados, `role="dialog"`/`aria-label`/fechamento por `Escape` nos 6 modais e pop-up de referência, contraste e alvos de toque melhorados, ajuste Z Fold com `OpenDyslexic`, debounce em Atlas/Tópicos, respeito a `saveData`, `onversionchange` no IndexedDB e `URL.revokeObjectURL` nos exports.
- **Licenciamento e higiene:** adicionados `LICENSE` (MIT) e `THIRD_PARTY_NOTICES.md`; `package.json` corrigido sem BOM/mojibake e validado estritamente nos testes.

## Sermões do capítulo (v47)

No leitor, um link abre os sermões do SermonAudio sobre o capítulo (`sermonaudio.com/sermons/scripture/<livro>/<capítulo>`) e outro os sermões em português. São só links: nada do site é copiado para o app.
