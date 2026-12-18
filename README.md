<p align="center">
  <img src="icons/icon.svg" alt="Ícone Legislação Compilada do TRE-CE" width="96" height="96" />
</p>

<h1 align="center">Legislação Compilada do TRE-CE</h1>

<p align="center">
  <strong>Busque, favorite e leia normas do TRE-CE no painel lateral e insira links da Legislação Compilada com um clique.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licen%C3%A7a-MIT-009aab.svg" alt="Licença MIT" /></a>
  <img src="https://img.shields.io/badge/Manifest-V3-009aab.svg" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Navegadores-Chrome%20%7C%20Edge-123456.svg" alt="Chrome e Edge" />
  <img src="https://img.shields.io/badge/Idioma-PT--BR-123456.svg" alt="Português do Brasil" />
  <img src="https://img.shields.io/badge/Privacidade-100%25%20Client--Side-0f5132.svg" alt="100% Client-Side" />
</p>

> [!IMPORTANT]
> **Projeto independente e não oficial:** esta extensão é uma iniciativa pessoal de código aberto, distribuída sob a licença **MIT**, **sem vínculo institucional, endosso ou responsabilidade oficial do Tribunal Regional Eleitoral do Ceará (TRE-CE)**. Todas as consultas utilizam exclusivamente dados públicos disponibilizados pelo Tribunal.

---

## Sobre o Projeto

Ao redigir despachos, pareceres, relatórios, ofícios ou e-mails, localizar o endereço atualizado de uma norma e formatar corretamente a referência consome tempo repetitivo. Esta extensão conecta seu navegador diretamente aos dados abertos do TRE-CE para encontrar normas em segundos, acompanhar o inteiro teor no painel lateral e inserir ou copiar o hiperlink já padronizado.

### Iniciativas públicas divulgadas e consumidas

- **[Portal da Legislação Compilada do TRE-CE](https://www.tre-ce.jus.br/legislacao/compilada/):** acervo público oficial com o texto compilado e atualizado dos atos normativos do Tribunal, destino final de todos os links gerados pela extensão e conteúdo exibido no painel lateral.
- **[API de Documentos do TRE-CE (Dados Abertos)](https://apps.tre-ce.jus.br/tre/api/get-docs/docs#/):** API REST pública oficial em OpenAPI que viabiliza a consulta aberta, transparente e estruturada de portarias, resoluções, provimentos e outros documentos institucionais.

---

## Principais Recursos

- **Busca instantânea multi-norma:** encontre atos por número, ano, `número/ano` ou palavras-chave da ementa, sem diferenciar acentos, pontuação ou maiúsculas/minúsculas.
- **Normas favoritas (⭐):** marque e desmarque as normas mais usadas na rotina do TRE-CE com um clique na estrela (`☆`/`★`), com filtro dedicado **Favoritas**, sincronização via `chrome.storage.sync` (com fallback automático para `chrome.storage.local`) e acesso rápido tanto no buscador quanto no painel lateral.
- **Painel lateral com a Legislação Compilada (`sidePanel` MV3):** consulte e navegue em `https://www.tre-ce.jus.br/legislacao/compilada/` (incluindo o inteiro teor de qualquer norma buscada ou favorita) enquanto trabalha em outras abas ou sistemas, com atalho de teclado **`Alt + Shift + P`** (personalizável no navegador), botões de voltar/avançar, início, **Base de normas** (abre a janela suspensa de pesquisa da API — também acessível pelo atalho **`Alt + Shift + L`**), recarregar, **localizar texto na página (`Ctrl+F`)**, favoritar a norma aberta (`☆`/`★`), gaveta de favoritas, abertura automática de links externos em nova aba e recursos nativos de acessibilidade (**tamanho do texto de 80% a 160%** via `A-`/`A+` ou `Ctrl + rolagem do mouse`, aplicado uniformemente a textos, abas, links, tabelas, notas *Vide* e referências; **leitura em voz alta nativa** via Web Speech API com controle de velocidade e leitura de trecho selecionado; **4 temas visuais** — Claro, Sépia, Escuro e Alto Contraste; **espaçamento confortável** e **guia de leitura**).
- **Índice Inteligente de Artigos + Citação Cirúrgica por Dispositivo:** ao abrir qualquer norma no painel lateral, a extensão monta automaticamente o **sumário de Títulos, Capítulos, Seções e Artigos** com **salto rápido (`Ir p/ Art.`)** e permite **copiar ou inserir no editor ativo** a citação formatada do dispositivo exato (ex.: `art. 42, § 2º, da Resolução TRE-CE nº 708/2018`) clicando no botão discreto `§` ao lado do artigo, na gaveta **Índice** ou selecionando qualquer parágrafo, inciso ou alínea no texto — com URL usando *Text Fragments* (`#:~:text=...`) para abrir diretamente no trecho citado já destacado.
- **Raio-X Normativo (Conexões + Destaque Visual de Alterações):** analisa localmente os links e remissões presentes na norma aberta para listar todas as normas conectadas (**Alteradoras**, **Vide** e **Citadas**) com selo de status cruzado com o cache local da API (**Vigente**, **Revogada**, **Sem efeito**, **Portal TRE-CE** ou **Externa**) e navegação direta sem perder o fio da leitura, além do botão **Histórico** para destacar visualmente dispositivos revogados/tachados, alterações (*Redação dada pela...*), inclusões (*Incluído pela...*) e notas *Vide*.
- **Formatação padronizada automática:**
  - Corrige abreviações `n.º` e `n.°` para `nº`.
  - Formata números com `.` como separador de milhares sem alterar o ano (ex.: `Resolução TRE-CE nº 1.042/2024`, `Portaria TRE-CE nº 1.000/2025`).
- **Busca automática pelo texto selecionado:** selecione uma citação no documento (ex.: `Portaria TRE-CE nº 10/2026` ou `Regimento Interno`) e acione a extensão para filtrar imediatamente a norma correspondente.
- **Integração dedicada ao editor do SEI (v5 e v4):**
  - Botão discreto com o ícone da coruja na barra de ferramentas do editor do SEI (`*.tre-ce.jus.br`).
  - Atalho `Alt + Shift + L` funcional também na janela popup do editor do SEI.
  - Inserção direta de hiperlinks clicáveis substituindo o texto selecionado, compatível com CKEditor 5 Multi-Root (SEI 5) e CKEditor 4 (SEI 4).
- **Ação múltipla para qualquer editor web:**
  - **Copiar link:** grava simultaneamente `text/html` (`<a href="...">...</a>`) e `text/plain` na área de transferência para colagem rica no SEI, Gmail, Google Docs e Microsoft Word.
  - **Inserir:** injeta diretamente no editor ativo — **SEI**, **Microsoft 365 Copilot** (`copilot.cloud.microsoft`, compatível com Lexical, Copilot Pages e Shadow DOM), **Google Docs**, **Word Online**, `contenteditable`, `textarea` e `input` — com fallback automático para a área de transferência.
  - **Bloqueio de segurança no CMS da Justiça Eleitoral:** a inserção direta em editores de texto é automaticamente desativada em `https://adm.justicaeleitoral.jus.br/*`, mantendo disponíveis a cópia de link e a consulta no painel lateral.
  - **Ler no painel lateral / Abrir em nova aba:** leia o inteiro teor no painel lateral ou abra a página oficial em nova aba.
- **Idioma PT-BR nativo (Chrome e Microsoft Edge):** configurado com `"default_locale": "pt_BR"` e `_locales/pt_BR/messages.json` para reconhecimento automático do português do Brasil no Microsoft Edge Add-ons e na Chrome Web Store.
- **Cache local inteligente e resiliência offline:** carga inicial ágil dos anos recentes, busca automática sob demanda quando um ano anterior é digitado, botão para carregar anos anteriores e cache compacto em `chrome.storage.local` (TTL de 24 horas).

---

## Normas Suportadas

| Categoria | Padrão de Link Gerado | Origem na API Pública |
| :--- | :--- | :--- |
| **Portarias do TRE-CE** | `Portaria TRE-CE nº 1.000/2025` | `GET /v1/portarias/tre-ce/{ano}` |
| **Portarias da CRE-CE** | `Portaria CRE-CE nº 3/2026` | `GET /v1/portarias/cre/{ano}` |
| **Portarias Conjuntas** | `Portaria Conjunta nº 16/2026` | `GET /v1/portarias/conjuntas/{ano}` |
| **Resoluções do TRE-CE** | `Resolução TRE-CE nº 1.042/2024` | `GET /v1/resolucoes/{ano}` |
| **Provimentos da CRE-CE** | `Provimento CRE-CE nº 6/2026` | `GET /v1/provimentos/{ano}` |

### Regulamentações especiais buscáveis pelo nome

Ao pesquisar ou selecionar o nome popular de uma destas três normas, a extensão **preserva o texto digitado** e aplica o link para a respectiva Resolução na Legislação Compilada:

| Termo buscado | Resolução de destino |
| :--- | :--- |
| **Regimento Interno** | [Resolução TRE-CE nº 708/2018](https://www.tre-ce.jus.br/legislacao/compilada/resolucao/2018/resolucao-no-708-de-2-de-agosto-de-2018) |
| **Regulamento da Secretaria** | [Resolução TRE-CE nº 1.083/2025](https://www.tre-ce.jus.br/legislacao/compilada/resolucao/2025/resolucao-no-1-083-de-24-de-outubro-de-2025) |
| **Código de Ética** | [Resolução TRE-CE nº 601/2015](https://www.tre-ce.jus.br/legislacao/compilada/resolucao/2015/resolucao-no-601-de-21-de-outubro-de-2015) |

---

## Instalação

### Via lojas oficiais
- **Google Chrome:** [Chrome Web Store](https://chromewebstore.google.com/detail/legisla%C3%A7%C3%A3o-compilada-do-t/cdngcapoapafkcgjkplkpmkcknggokke).
- **Microsoft Edge:** [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/legisla%C3%A7%C3%A3o-compilada-do-t/ifnodcofkhncanfjpakdjijhpcacdifl).

### Instalação manual (Modo Desenvolvedor / *Load unpacked*)

1. Baixe a release mais recente ou clone este repositório:
   ```bash
   git clone https://github.com/luthiano/tre-ce-legislacao-compilada-linker.git
   ```
2. Abra `chrome://extensions` (Google Chrome) ou `edge://extensions` (Microsoft Edge).
3. Ative o **Modo do desenvolvedor** (*Developer mode*).
4. Clique em **Carregar sem compactação** (*Load unpacked*) e selecione a pasta do projeto.
5. Fixe o ícone da coruja na barra do navegador ou use o atalho **`Alt + Shift + L`** (personalizável em `chrome://extensions/shortcuts` ou `edge://extensions/shortcuts`).

---

## Privacidade e Permissões

Esta extensão funciona **100% no navegador do usuário (*client-side*)**. Não há servidores intermediários, telemetria, analytics ou coleta de texto de documentos. Consulte a [Política de Privacidade](PRIVACY.md) completa.

| Permissão / Host | Finalidade estrita |
| :--- | :--- |
| `storage` | Salvar o cache local compacto das normas públicas (24h) e persistir normas favoritas (`sync` com fallback `local`). |
| `activeTab` | Acessar a aba atual apenas quando você aciona a extensão para ler seleção, verificar bloqueio de domínio ou inserir link. |
| `scripting` | Ler texto selecionado e inserir o hiperlink no editor ativo sob demanda do usuário (exceto em `adm.justicaeleitoral.jus.br`). |
| `clipboardWrite` | Copiar o hiperlink formatado (`text/html` + `text/plain`) para a área de transferência. |
| `sidePanel` | Exibir a Legislação Compilada do TRE-CE no painel lateral nativo do Chrome e do Microsoft Edge. |
| `declarativeNetRequestWithHostAccess` | Remover cabeçalhos restritivos de enquadramento (`X-Frame-Options`) exclusivamente para `sub_frame` originado no painel lateral da extensão ao carregar páginas públicas do TRE-CE. |
| `contextMenus` | Adicionar atalho no menu de contexto do ícone da extensão para abrir o painel lateral. |
| `https://apps.tre-ce.jus.br/*` | Consultar a [API de Documentos do TRE-CE](https://apps.tre-ce.jus.br/tre/api/get-docs/docs#/) (dados públicos abertos). |
| `https://*.tre-ce.jus.br/*` | Exibir o ícone da extensão na barra do editor do SEI, inserir links e carregar a Legislação Compilada no painel lateral. |
| `https://docs.google.com/*` | Suportar leitura de seleção e inserção via `paste` no Google Docs. |
| `https://*.sharepoint.com/*`, `https://*.officeapps.live.com/*`, `https://*.office.com/*` | Suportar leitura de seleção e inserção no Microsoft Word Online (Microsoft 365). |
| `https://*.cloud.microsoft/*` | Suportar leitura de seleção e inserção de links no editor do Microsoft 365 Copilot (`copilot.cloud.microsoft`). |

---

## Arquitetura e Desenvolvimento

Sem etapas obrigatórias de build nem dependências de terceiros: JavaScript puro (ES Modules, Manifest V3), fácil de auditar e contribuir.

```text
tre-ce-legislacao-compilada-linker/
├── manifest.json             # Manifesto MV3 (Chrome e Edge, default_locale: pt_BR)
├── _locales/
│   └── pt_BR/
│       └── messages.json     # Mensagens padrão PT-BR (Chrome Web Store / Edge Add-ons)
├── LICENSE                   # Licença MIT
├── PRIVACY.md                # Política de Privacidade
├── README.md                 # Documentação do projeto
├── icons/                    # Ícone vetorial SVG e PNGs (16, 32, 48, 128 px)
├── src/
│   ├── api.js                # Cliente HTTP (timeout 9s, carga progressiva e sanitização)
│   ├── background.js         # Service worker MV3 (janela SEI, sidePanel e regras DNR)
│   ├── cache.js              # Cache compacto v4 em chrome.storage.local (TTL 24h)
│   ├── clipboard.js          # Cópia rica text/html + text/plain com fallback
│   ├── favorites.js          # Persistência de normas favoritas (sync particionado + local)
│   ├── inserter.js           # Inserção multi-editor (SEI, Copilot/Lexical, Docs, Word) + bloqueio adm.JE
│   ├── sei-main-bridge.js    # Ponte em world: MAIN para CKEditor 5 (SEI 5) e CKEditor 4
│   ├── sei-toolbar.js        # Botão na barra de ferramentas e atalho Alt+Shift+L no SEI
│   ├── utils.js              # Sanitização, formatação SEI, normas especiais, URLs e busca
│   ├── popup.html            # Interface da janela de busca e favoritas
│   ├── popup.css             # Estilos leves e acessíveis
│   ├── popup.js              # Controlador do popup (DOM seguro, sem innerHTML)
│   ├── sidepanel.html        # Interface do painel lateral da Legislação Compilada
│   ├── sidepanel.css         # Estilos responsivos e modo claro/escuro do painel lateral
│   ├── sidepanel.js          # Controlador do painel lateral (navegação, índice, raio-x e acessibilidade)
│   ├── sidepanel-intelligence.js # Citação cirúrgica (Text Fragments), busca de artigos e Raio-X normativo
│   ├── sidepanel-prefs.js    # Persistência de preferências de acessibilidade, histórico e leitura
│   ├── sidepanel-speech.js   # Segmentação de texto e seleção de voz PT-BR (Web Speech API)
│   ├── sidepanel-reader.css  # Modo leitura simplificado, temas visuais e guia exclusivos do iframe
│   └── sidepanel-reader.js   # Restrição de links, busca, otimização de espaço e acessibilidade no iframe
└── tests/
    └── test-runner.html      # Suíte de testes automatizados no navegador
```

### Executando os testes localmente

Sirva a pasta raiz com qualquer servidor HTTP local (ex.: `python3 -m http.server 8000`) e abra `http://localhost:8000/tests/test-runner.html` no Chrome ou Edge.

---

## Contribuições e Licença

Sugestões, relatos de erro e *pull requests* são bem-vindos via [Issues](https://github.com/luthiano/tre-ce-legislacao-compilada-linker/issues).

Distribuído sob a licença **[MIT](LICENSE)**.
