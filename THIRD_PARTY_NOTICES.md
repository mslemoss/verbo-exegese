# Avisos de Terceiros (Third-Party Notices)

O código próprio do **Verbo & Exegese** é licenciado sob a licença MIT (veja [LICENSE](LICENSE)). Abaixo estão as bibliotecas embutidas, fontes e serviços externos utilizados pelo aplicativo.

## Bibliotecas e fontes embutidas no repositório

| Recurso | Arquivo(s) | Versão | Licença |
| :--- | :--- | :--- | :--- |
| **Lucide Icons** | `js/vendor/lucide.min.js` | `0.460.0` | ISC |
| **Leaflet** | `js/vendor/leaflet.js`, `css/leaflet.css` | `1.9.4` | BSD-2-Clause |
| **OpenDyslexic** | `fonts/opendyslexic-latin-400-normal.woff2`, `fonts/opendyslexic-latin-700-normal.woff2` | — | SIL Open Font License 1.1 (texto em `fonts/OpenDyslexic-OFL.txt`) |
| **Tailwind CSS** (gerado em build-time) | `css/tailwind.css` | `3.4.17` | MIT |

## Serviços e dados externos acessados em tempo de execução

- **OpenStreetMap Tiles** (`tile.openstreetmap.org`) — dados cartográficos © colaboradores do OpenStreetMap (ODbL).
- **Bolls.life API** (`bolls.life`) — consulta de traduções bíblicas, textos originais, busca e léxico (BDB/Thayer, Strong's e Gesenius).
- **Free Use Bible API** (`bible.helloao.org`) — referências cruzadas abertas e comentários clássicos em domínio público/abertos.
- **MyMemory** (`api.mymemory.translated.net`) — tradução automática sob demanda de comentários e verbetes em inglês.
- **Google Fonts** (`fonts.googleapis.com` / `fonts.gstatic.com`) — fontes `Crimson Pro`, `Inter` e `Noto Sans Hebrew`.
- **Links externos abertos em nova aba** — SermonAudio (`sermonaudio.com`), SIB Goiânia / Pr. Leandro B. Peixoto (`sibgoiania.org`), Spurgeon Archive (`spurgeon.org`), Ligonier PT (`pt.ligonier.org`), Site do Pastor (`sitedopastor.com.br`) e Bible Literary Structure (`bible.literarystructure.info`).

## Conteúdo protegido por direitos autorais (fora do repositório)

- **Datas e referências apenas:** `data/kalendar.json` (plano Kalendar) e `data/lectionary.json` (Lecionário Comum Revisado da IECLB) armazenam apenas datas litúrgicas e referências bíblicas, sem o texto integral das obras.
- **Importação local pelo usuário (IndexedDB):** letras de hinos (`ve_hymn_lyrics`), catálogo de comentários/dicionários do Google Drive (`ve_drive_library`) e livros de Teologia Sistemática (`ve_systheo`) não são versionados no repositório público; cada usuário importa seus próprios arquivos `.json` localmente no aparelho.
