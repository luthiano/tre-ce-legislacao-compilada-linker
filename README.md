<p align="center">
  <img src="icons/icon.svg" alt="Ícone Legislação Compilada do TRE-CE" width="96" height="96" />
</p>

<h1 align="center">Legislação Compilada do TRE-CE</h1>

<p align="center">
  <strong>Busque portarias, resoluções, provimentos e regulamentações do TRE-CE e insira links da Legislação Compilada com um clique.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licen%C3%A7a-MIT-009aab.svg" alt="Licença MIT" /></a>
  <img src="https://img.shields.io/badge/Manifest-V3-009aab.svg" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Navegadores-Chrome%20%7C%20Edge-123456.svg" alt="Chrome e Edge" />
  <img src="https://img.shields.io/badge/Privacidade-100%25%20Client--Side-0f5132.svg" alt="100% Client-Side" />
</p>

> [!IMPORTANT]
> **Projeto independente e não oficial:** esta extensão é uma iniciativa pessoal de código aberto, distribuída sob a licença **MIT**, **sem vínculo institucional, endosso ou responsabilidade oficial do Tribunal Regional Eleitoral do Ceará (TRE-CE)**. Todas as consultas utilizam exclusivamente dados públicos disponibilizados pelo Tribunal.

---

## Sobre o Projeto

Ao redigir despachos, pareceres, relatórios, ofícios ou e-mails, localizar o endereço atualizado de uma norma e formatar corretamente a referência consome tempo repetitivo. Esta extensão conecta seu navegador diretamente aos dados abertos do TRE-CE para encontrar normas em segundos e inserir ou copiar o hiperlink já padronizado.

### Iniciativas públicas divulgadas e consumidas

- **[Portal da Legislação Compilada do TRE-CE](https://www.tre-ce.jus.br/legislacao/compilada/):** acervo público oficial com o texto compilado e atualizado dos atos normativos do Tribunal, destino final de todos os links gerados pela extensão.
- **[API de Documentos do TRE-CE (Dados Abertos)](https://apps.tre-ce.jus.br/tre/api/get-docs/docs#/):** API REST pública oficial em OpenAPI que viabiliza a consulta aberta, transparente e estruturada de portarias, resoluções, provimentos e outros documentos institucionais.

---

## Principais Recursos

- **Busca instantânea multi-norma:** encontre atos por número, ano, `número/ano` ou palavras-chave da ementa, sem diferenciar acentos, pontuação ou maiúsculas/minúsculas.
- **Formatação padronizada automática:**
  - Corrige abreviações `n.º` e `n.°` para `nº`.
  - Formata números com `.` como separador de milhares sem alterar o ano (ex.: `Resolução TRE-CE nº 1.042/2024`, `Portaria TRE-CE nº 1.000/2025`).
- **Busca automática pelo texto selecionado:** selecione uma citação no documento (ex.: `Portaria TRE-CE nº 10/2026` ou `Regimento Interno`) e acione a extensão para filtrar imediatamente a norma correspondente.
- **Integração dedicada ao editor do SEI (v5 e v4):**
  - Botão discreto com o ícone da coruja na barra de ferramentas do editor do SEI (`*.tre-ce.jus.br`).
  - Atalho `Alt + Shift + L` funcional também na janela popup do editor do SEI.
  - Inserção direta de hiperlinks clicáveis substituindo o texto selecionado, compatível com CKEditor 5 Multi-Root (SEI 5) e CKEditor 4 (SEI 4).
- **Ação dupla para qualquer editor web:**
  - **Copiar link:** grava simultaneamente `text/html` (`<a href="...">...</a>`) e `text/plain` na área de transferência para colagem rica no SEI, Gmail, Google Docs e Microsoft Word.
  - **Inserir:** injeta diretamente no editor ativo (`SEI`, `contenteditable`, `textarea`, `input` e tentativa via `paste` no Google Docs e Word Online), com fallback automático para a área de transferência.
  - **Abrir:** abre a página oficial da norma na Legislação Compilada em nova aba.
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

### Via lojas oficiais *(em preparação)*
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
| `storage` | Salvar o cache local compacto das normas públicas por 24 horas. |
| `activeTab` | Acessar a aba atual apenas quando você aciona a extensão para ler seleção ou inserir link. |
| `scripting` | Ler texto selecionado e inserir o hiperlink no editor ativo sob demanda do usuário. |
| `clipboardWrite` | Copiar o hiperlink formatado (`text/html` + `text/plain`) para a área de transferência. |
| `https://apps.tre-ce.jus.br/*` | Consultar a [API de Documentos do TRE-CE](https://apps.tre-ce.jus.br/tre/api/get-docs/docs#/). |
| `https://*.tre-ce.jus.br/*` | Exibir o ícone da extensão na barra do editor do SEI e inserir links diretamente no documento. |
| `https://docs.google.com/*` | Suportar leitura de seleção e tentativa de colagem no Google Docs. |
| `https://*.sharepoint.com/*`, `https://*.officeapps.live.com/*`, `https://*.office.com/*` | Suportar leitura de seleção e tentativa de colagem no Microsoft Word Online (Microsoft 365). |

---

## Arquitetura e Desenvolvimento

Sem etapas obrigatórias de build nem dependências de terceiros: JavaScript puro (ES Modules, Manifest V3), fácil de auditar e contribuir.

```text
tre-ce-legislacao-compilada-linker/
├── manifest.json             # Manifesto MV3 (Chrome e Edge)
├── LICENSE                   # Licença MIT
├── PRIVACY.md                # Política de Privacidade
├── README.md                 # Documentação do projeto
├── icons/                    # Ícone vetorial SVG e PNGs (16, 32, 48, 128 px)
├── src/
│   ├── api.js                # Cliente HTTP (timeout 9s, carga progressiva e sanitização)
│   ├── background.js         # Service worker MV3 (janela de busca acionada pelo SEI)
│   ├── cache.js              # Cache compacto v4 em chrome.storage.local (TTL 24h)
│   ├── clipboard.js          # Cópia rica text/html + text/plain com fallback
│   ├── inserter.js           # Leitura de seleção e inserção resiliente multi-editor
│   ├── sei-main-bridge.js    # Ponte em world: MAIN para CKEditor 5 (SEI 5) e CKEditor 4
│   ├── sei-toolbar.js        # Botão na barra de ferramentas e atalho Alt+Shift+L no SEI
│   ├── utils.js              # Sanitização, formatação SEI, normas especiais e busca
│   ├── popup.html            # Interface da janela de busca
│   ├── popup.css             # Estilos leves e acessíveis
│   └── popup.js              # Controlador de interface (DOM seguro, sem innerHTML)
└── tests/
    └── test-runner.html      # Suíte de testes automatizados no navegador
```

### Executando os testes localmente

Sirva a pasta raiz com qualquer servidor HTTP local (ex.: `python3 -m http.server 8000`) e abra `http://localhost:8000/tests/test-runner.html` no Chrome ou Edge.

---

## Contribuições e Licença

Sugestões, relatos de erro e *pull requests* são bem-vindos via [Issues](https://github.com/luthiano/tre-ce-legislacao-compilada-linker/issues).

Distribuído sob a licença **[MIT](LICENSE)**.
