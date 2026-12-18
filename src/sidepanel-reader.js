/**
 * Content script do modo simplificado do painel lateral (Side Panel MV3).
 * Atua EXCLUSIVAMENTE quando uma página HTML de tre-ce.jus.br/legislacao/compilada* está
 * carregada dentro do iframe da própria extensão (validando sub-frame + ancestorOrigins).
 * Em abas normais do navegador ou em iframes de terceiros, encerra imediatamente sem alterar o DOM.
 */
(function initSidePanelReaderScope(globalScope) {
  const READER_CLASS = "tre-ce-sidepanel-reader";
  const HOME_CLASS = "tre-ce-sidepanel-home";
  const DARK_CLASS = "tre-ce-sidepanel-dark";
  const SEPIA_CLASS = "tre-ce-sidepanel-sepia";
  const HC_CLASS = "tre-ce-sidepanel-hc";
  const SPACING_CLASS = "tre-ce-sidepanel-spacing";
  const GUIDE_CLASS = "tre-ce-sidepanel-guide-on";
  const HISTORY_ON_CLASS = "tre-ce-sidepanel-history-on";
  const HIST_REVOKED_CLASS = "tre-ce-hist-revoked";
  const HIST_ALTERED_CLASS = "tre-ce-hist-altered";
  const HIST_INCLUDED_CLASS = "tre-ce-hist-included";
  const HIST_VIDE_CLASS = "tre-ce-hist-vide";
  const JUMP_FLASH_CLASS = "tre-ce-jump-flash";
  const ART_CITE_BTN_CLASS = "tre-ce-art-cite-btn";
  const DEVICE_BAR_ID = "tre-ce-device-bar";
  const GUIDE_ELEMENT_ID = "tre-ce-reading-guide";
  const EMPTY_BLOCK_CLASS = "tre-ce-reader-empty";
  const FIND_MARK_CLASS = "tre-ce-find-mark";
  const FIND_CURRENT_CLASS = "tre-ce-find-mark-current";
  const PREFS_STORAGE_KEY = "tre_ce_sidepanel_prefs_v1";
  const READER_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_PAGE_INFO";
  const OPEN_EXTERNAL_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_OPEN_EXTERNAL";
  const APPLY_PREFS_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_APPLY_PREFS";
  const STEP_FONT_SCALE_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_STEP_FONT";
  const FIND_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_FIND";
  const FIND_RESULT_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_FIND_RESULT";
  const OPEN_FIND_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_OPEN_FIND";
  const GET_READABLE_TEXT_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_GET_READABLE_TEXT";
  const READABLE_TEXT_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_READABLE_TEXT";
  const NORM_ANALYSIS_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_NORM_ANALYSIS";
  const JUMP_TO_NODE_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_JUMP_TO_NODE";
  const JUMP_RESULT_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_JUMP_RESULT";
  const CITE_DEVICE_MESSAGE_TYPE = "TRE_CE_SIDEPANEL_CITE_DEVICE";
  const WHEEL_ZOOM_THROTTLE_MS = 90;
  const MAX_FIND_MATCHES = 1500;
  const FIND_SKIP_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEXTAREA",
    "INPUT",
    "SELECT",
    "OPTION",
    "SVG",
    "TEMPLATE",
    "IFRAME",
  ]);
  const TITLE_SUFFIX_RE = /\s*[—–-]\s*Tribunal Regional Eleitoral do Ceará\s*$/i;
  const LEGISLACAO_COMPILADA_PREFIX = "/legislacao/compilada";
  const MIN_FONT_SCALE = 80;
  const MAX_FONT_SCALE = 160;
  const DEFAULT_FONT_SCALE = 100;
  const VALID_THEMES = new Set(["light", "sepia", "dark", "high-contrast"]);

  function normalizeOrigin(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl) return "";
    try {
      return new URL(rawUrl).origin;
    } catch {
      return "";
    }
  }

  function clampFontScale(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_FONT_SCALE;
    const snapped = Math.round(num / 10) * 10;
    return Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, snapped));
  }

  function normalizeTheme(value) {
    const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
    return VALID_THEMES.has(clean) ? clean : "light";
  }

  function isHtmlDocument(doc) {
    if (!doc) return false;
    const contentType = typeof doc.contentType === "string" ? doc.contentType.toLowerCase() : "";
    if (!contentType) return true;
    return contentType.includes("html");
  }

  /**
   * Valida que o contexto atual é estritamente um sub-frame hospedado pela extensão.
   */
  function isInsideExtensionSidePanelFrame(win, extUrlOrOrigin) {
    if (!win) return false;
    const extOrigin = normalizeOrigin(extUrlOrOrigin);
    if (!extOrigin || !extOrigin.startsWith("chrome-extension://")) {
      return false;
    }

    let isSubFrame = false;
    try {
      isSubFrame = win.self !== win.top;
    } catch {
      isSubFrame = true;
    }
    if (!isSubFrame) return false;

    const origins = win.location && win.location.ancestorOrigins;
    if (origins && typeof origins.length === "number" && origins.length > 0) {
      for (let i = 0; i < origins.length; i += 1) {
        if (origins[i] === extOrigin) return true;
      }
      return false;
    }

    // Fallback defensivo caso ancestorOrigins não esteja populado
    const referrer = win.document && typeof win.document.referrer === "string" ? win.document.referrer : "";
    return referrer.startsWith(`${extOrigin}/`);
  }

  /**
   * Aceita estritamente URLs internas da Legislação Compilada do TRE-CE
   * (https://www.tre-ce.jus.br/legislacao/compilada e subpáginas, ou tre-ce.jus.br equivalente).
   */
  function isSameSidePanelNavigationUrl(rawHref, baseHref = "https://www.tre-ce.jus.br/legislacao/compilada/") {
    if (typeof rawHref !== "string" || !rawHref.trim()) return false;
    const trimmed = rawHref.trim();
    if (trimmed.startsWith("#")) return true;
    try {
      const parsed = new URL(trimmed, baseHref);
      if (parsed.protocol !== "https:") return false;
      const host = parsed.hostname.toLowerCase();
      if (host !== "www.tre-ce.jus.br" && host !== "tre-ce.jus.br") return false;
      const pathname = parsed.pathname.toLowerCase();
      return (
        pathname === LEGISLACAO_COMPILADA_PREFIX ||
        pathname.startsWith(`${LEGISLACAO_COMPILADA_PREFIX}/`)
      );
    } catch {
      return false;
    }
  }

  function resolveExternalHttpUrl(rawHref, baseHref) {
    if (typeof rawHref !== "string" || !rawHref.trim()) return null;
    try {
      const parsed = new URL(rawHref.trim(), baseHref);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      return parsed.href;
    } catch {
      return null;
    }
  }

  function cleanBlockText(node) {
    if (!node || typeof node.textContent !== "string") return "";
    return node.textContent.replace(/[\u00a0\u200b\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  }

  function hasMeaningfulContent(node) {
    if (!node) return false;
    if (cleanBlockText(node).length > 0) return true;
    if (typeof node.querySelector === "function") {
      return Boolean(node.querySelector("img, table, iframe, input, button, a[href], svg, video, audio"));
    }
    return false;
  }

  /**
   * Oculta elementos vazios na área de cabeçalho/ementa da norma (ex.: div.leg-compilada-ementa
   * contendo apenas espaços, &nbsp;, <br> ou <p></p>), preservando intactas ementas com texto real.
   */
  function collapseEmptyNormBlocks(root) {
    if (!root || typeof root.querySelectorAll !== "function") return 0;
    let collapsed = 0;

    const ementas = root.querySelectorAll(".leg-compilada-ementa");
    for (const el of ementas) {
      if (!hasMeaningfulContent(el)) {
        el.classList.add(EMPTY_BLOCK_CLASS);
        collapsed += 1;
      } else {
        el.classList.remove(EMPTY_BLOCK_CLASS);
      }
    }

    const topoExtraBlocks = root.querySelectorAll(
      ".leg-compilada-topo > div:not(.leg-compilada-titulo):not(.leg-compilada-brasao):not(.leg-compilada-texto):not(.leg-compilada-ementa), .leg-compilada-topo > p, .leg-compilada-topo > br"
    );
    for (const el of topoExtraBlocks) {
      if (el.tagName === "BR" || !hasMeaningfulContent(el)) {
        el.classList.add(EMPTY_BLOCK_CLASS);
        collapsed += 1;
      }
    }

    return collapsed;
  }

  function extractReadablePageTitle(doc) {
    if (!doc) return "";
    const candidates = [
      doc.querySelector && doc.querySelector(".leg-compilada-titulo h1"),
      doc.querySelector && doc.querySelector("#content > h2"),
      doc.querySelector && doc.querySelector("#content h1"),
    ];
    for (const node of candidates) {
      const text = cleanBlockText(node);
      if (text) return text;
    }
    const docTitle = typeof doc.title === "string" ? doc.title.replace(TITLE_SUFFIX_RE, "").trim() : "";
    return docTitle;
  }

  function extractNormMetadata(doc) {
    if (!doc) {
      return { isNormPage: false, pageTitle: "", normTitle: "", ementa: "" };
    }
    const normTitleNode = doc.querySelector && doc.querySelector(".leg-compilada-titulo h1");
    const normSection = doc.querySelector && doc.querySelector("section#texto-conteudo.leg-compilada-ato");
    const ementaNode = doc.querySelector && doc.querySelector(".leg-compilada-ementa");

    const normTitle = cleanBlockText(normTitleNode);
    const ementa = ementaNode && hasMeaningfulContent(ementaNode) ? cleanBlockText(ementaNode) : "";
    const isNormPage = Boolean(normSection || normTitle);
    const pageTitle = normTitle || extractReadablePageTitle(doc);

    return {
      isNormPage,
      pageTitle,
      normTitle,
      ementa,
    };
  }

  function isLegislacaoHomeUrl(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      if (host !== "www.tre-ce.jus.br" && host !== "tre-ce.jus.br") return false;
      const cleanPath = parsed.pathname.toLowerCase().replace(/\/+$/, "");
      return cleanPath === LEGISLACAO_COMPILADA_PREFIX;
    } catch {
      return false;
    }
  }

  /**
   * Ajusta atributo target de links renderizados no painel lateral:
   * - Links internos à Legislação Compilada (e âncoras #...): permanecem no painel lateral (_self).
   * - Links externos: recebem _blank (e cliques também são interceptados via postMessage).
   */
  function rewriteInternalNormLinks(root, baseHref) {
    if (!root || typeof root.querySelectorAll !== "function") return { internal: 0, external: 0 };
    let internal = 0;
    let external = 0;
    const links = root.querySelectorAll("a[href]");
    for (const link of links) {
      const rawHref = (link.getAttribute("href") || "").trim();
      if (!rawHref || /^(?:javascript|mailto|tel):/i.test(rawHref)) continue;

      if (isSameSidePanelNavigationUrl(rawHref, baseHref)) {
        if ((link.getAttribute("target") || "").trim().toLowerCase() === "_blank") {
          link.setAttribute("target", "_self");
          internal += 1;
        }
      } else {
        const externalUrl = resolveExternalHttpUrl(rawHref, baseHref);
        if (externalUrl) {
          link.setAttribute("target", "_blank");
          link.setAttribute("rel", "noopener noreferrer");
          external += 1;
        }
      }
    }
    return { internal, external };
  }

  function syncReadingGuideElement(doc, enabled) {
    if (!doc) return null;
    const existing = doc.getElementById ? doc.getElementById(GUIDE_ELEMENT_ID) : null;
    if (!enabled) {
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      return null;
    }
    if (existing) return existing;
    if (!doc.body || typeof doc.createElement !== "function") return null;
    const guide = doc.createElement("div");
    guide.id = GUIDE_ELEMENT_ID;
    guide.className = "tre-ce-reading-guide";
    guide.setAttribute("aria-hidden", "true");
    doc.body.appendChild(guide);
    return guide;
  }

  function applyReaderPreferences(doc, prefs) {
    if (!doc || !doc.documentElement) {
      return {
        fontScale: DEFAULT_FONT_SCALE,
        theme: "light",
        comfortableSpacing: false,
        readingGuide: false,
        highlightHistory: false,
      };
    }
    const fontScale = clampFontScale(prefs && prefs.fontScale);
    const theme = normalizeTheme(prefs && prefs.theme);
    const comfortableSpacing = Boolean(prefs && prefs.comfortableSpacing);
    const readingGuide = Boolean(prefs && prefs.readingGuide);
    const highlightHistory = Boolean(prefs && prefs.highlightHistory);

    doc.documentElement.style.setProperty("--tre-ce-reader-font-scale", String(fontScale / 100));
    doc.documentElement.classList.toggle(DARK_CLASS, theme === "dark");
    doc.documentElement.classList.toggle(SEPIA_CLASS, theme === "sepia");
    doc.documentElement.classList.toggle(HC_CLASS, theme === "high-contrast");
    doc.documentElement.classList.toggle(SPACING_CLASS, comfortableSpacing);
    doc.documentElement.classList.toggle(GUIDE_CLASS, readingGuide);
    doc.documentElement.classList.toggle(HISTORY_ON_CLASS, highlightHistory);
    syncReadingGuideElement(doc, readingGuide);

    return { fontScale, theme, comfortableSpacing, readingGuide, highlightHistory };
  }

  function loadStoredPreferences(doc) {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get(PREFS_STORAGE_KEY, (data) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const stored = data && data[PREFS_STORAGE_KEY];
        if (stored) {
          applyReaderPreferences(doc, stored);
        }
      });
    } catch {
      // ignora
    }
  }

  /**
   * Extrai o texto limpo para leitura em voz alta nativa (Web Speech API):
   * - Se houver texto selecionado na norma, prioriza a seleção.
   * - Caso contrário, extrai título, ementa, corpo, referências e notas Vide visíveis
   *   preservando pausas entre parágrafos e ignorando controles de interface.
   */
  function extractReadableSpeechPayload(doc, win = null) {
    if (!doc) return { source: "page", text: "" };

    try {
      const sel = win && typeof win.getSelection === "function" ? win.getSelection() : null;
      const selText = sel ? String(sel.toString() || "").replace(/[\u00a0\u200b\ufeff]/g, " ").replace(/\s+/g, " ").trim() : "";
      if (selText.length >= 2) {
        return { source: "selection", text: selText };
      }
    } catch {
      // segue para leitura da página inteira
    }

    const root =
      (doc.querySelector && (doc.querySelector("#texto-conteudo") || doc.querySelector("#content"))) ||
      doc.body;
    if (!root || typeof root.cloneNode !== "function") {
      return { source: "page", text: "" };
    }

    const clone = root.cloneNode(true);
    const removeSelectors = [
      "script",
      "style",
      "noscript",
      "svg",
      "iframe",
      ".btn-group",
      ".leg-compilada-brasao",
      ".leg-compilada-texto",
      ".tre-ce-reader-empty",
      `.${ART_CITE_BTN_CLASS}`,
      `#${DEVICE_BAR_ID}`,
      `#${GUIDE_ELEMENT_ID}`,
      "[hidden]",
      "[aria-hidden='true']",
    ];
    for (const sel of removeSelectors) {
      const nodes = clone.querySelectorAll ? clone.querySelectorAll(sel) : [];
      for (const node of nodes) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    }

    const blockSelector = "h1, h2, h3, h4, h5, h6, p, li, blockquote, tr, .leg-compilada-ementa";
    const blocks = clone.querySelectorAll ? Array.from(clone.querySelectorAll(blockSelector)) : [];
    const lines = [];

    for (const block of blocks) {
      if (
        block.matches &&
        block.matches(".leg-compilada-ementa") &&
        block.querySelector &&
        block.querySelector("p, li")
      ) {
        continue;
      }
      if (block.tagName === "TR" && block.querySelector && block.querySelector("p")) {
        continue;
      }
      const txt = cleanBlockText(block);
      if (txt && lines[lines.length - 1] !== txt) {
        lines.push(txt);
      }
    }

    const joined = lines.length > 0 ? lines.join("\n") : cleanBlockText(clone);
    return {
      source: "page",
      text: joined.trim(),
    };
  }

  function normalizeSearchStringWithMap(str) {
    const source = typeof str === "string" ? str : "";
    let normalized = "";
    const indexMap = [];
    for (let i = 0; i < source.length; i += 1) {
      const stripped = source[i]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      for (let j = 0; j < stripped.length; j += 1) {
        normalized += stripped[j];
        indexMap.push(i);
      }
    }
    return { normalized, indexMap };
  }

  function clearFindHighlights(doc) {
    if (!doc || typeof doc.querySelectorAll !== "function") return 0;
    const marks = Array.from(doc.querySelectorAll(`mark.${FIND_MARK_CLASS}`));
    const parents = new Set();
    for (const mark of marks) {
      const parent = mark.parentNode;
      if (!parent) continue;
      const textNode = doc.createTextNode(mark.textContent || "");
      parent.replaceChild(textNode, mark);
      parents.add(parent);
    }
    for (const parent of parents) {
      if (typeof parent.normalize === "function") {
        parent.normalize();
      }
    }
    return marks.length;
  }

  function isElementHiddenForFind(el, win) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (FIND_SKIP_TAGS.has(cur.tagName)) return true;
      if (cur.id === "ferramentas-painel" || cur.id === GUIDE_ELEMENT_ID || cur.id === DEVICE_BAR_ID) return true;
      if (cur.hidden) return true;
      if (
        cur.classList &&
        (cur.classList.contains(EMPTY_BLOCK_CLASS) ||
          cur.classList.contains(ART_CITE_BTN_CLASS) ||
          cur.classList.contains("leg-compilada-brasao") ||
          cur.classList.contains("leg-compilada-texto"))
      ) {
        return true;
      }
      if (win && typeof win.getComputedStyle === "function" && cur.isConnected) {
        try {
          const style = win.getComputedStyle(cur);
          if (style && (style.display === "none" || style.visibility === "hidden")) {
            return true;
          }
        } catch {
          // ignora caso elemento esteja em documento sintético de teste
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function focusFindMark(marks, activeIdx) {
    if (!Array.isArray(marks) || marks.length === 0) return -1;
    const bounded = ((activeIdx % marks.length) + marks.length) % marks.length;
    for (let i = 0; i < marks.length; i += 1) {
      marks[i].classList.toggle(FIND_CURRENT_CLASS, i === bounded);
    }
    const target = marks[bounded];
    if (target && typeof target.scrollIntoView === "function") {
      try {
        target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      } catch {
        target.scrollIntoView();
      }
    }
    return bounded;
  }

  /**
   * Localiza e destaca ocorrências (insensível a acentos e maiúsculas/minúsculas)
   * exclusivamente via DOM APIs seguras (sem innerHTML).
   */
  function highlightFindMatches(doc, rawQuery, win = null) {
    clearFindHighlights(doc);
    const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
    const { normalized: normQuery } = normalizeSearchStringWithMap(query);
    if (!doc || !normQuery) {
      return { query, total: 0, activeIndex: 0, marks: [] };
    }

    const root =
      (doc.querySelector && (doc.querySelector("#texto-conteudo") || doc.querySelector("#content"))) ||
      doc.body;
    if (!root || typeof doc.createTreeWalker !== "function") {
      return { query, total: 0, activeIndex: 0, marks: [] };
    }

    const showText = typeof NodeFilter !== "undefined" ? NodeFilter.SHOW_TEXT : 4;
    const walker = doc.createTreeWalker(root, showText);
    const textNodes = [];
    let currentNode = walker.nextNode();
    while (currentNode) {
      if (
        currentNode.nodeValue &&
        currentNode.nodeValue.trim().length > 0 &&
        currentNode.parentElement &&
        !isElementHiddenForFind(currentNode.parentElement, win)
      ) {
        textNodes.push(currentNode);
      }
      currentNode = walker.nextNode();
    }

    const marks = [];
    for (const node of textNodes) {
      if (marks.length >= MAX_FIND_MATCHES) break;
      const original = node.nodeValue || "";
      const { normalized, indexMap } = normalizeSearchStringWithMap(original);
      if (!normalized.includes(normQuery)) continue;

      const ranges = [];
      let searchPos = 0;
      while (searchPos <= normalized.length - normQuery.length && marks.length + ranges.length < MAX_FIND_MATCHES) {
        const hit = normalized.indexOf(normQuery, searchPos);
        if (hit === -1) break;
        const origStart = indexMap[hit];
        const origEnd = indexMap[hit + normQuery.length - 1] + 1;
        if (origStart !== undefined && origEnd > origStart) {
          ranges.push([origStart, origEnd]);
        }
        searchPos = hit + normQuery.length;
      }

      if (ranges.length === 0) continue;

      const fragment = doc.createDocumentFragment();
      let cursor = 0;
      for (const [start, end] of ranges) {
        if (start > cursor) {
          fragment.appendChild(doc.createTextNode(original.slice(cursor, start)));
        }
        const mark = doc.createElement("mark");
        mark.className = FIND_MARK_CLASS;
        mark.dataset.treCeFindIndex = String(marks.length);
        mark.textContent = original.slice(start, end);
        fragment.appendChild(mark);
        marks.push(mark);
        cursor = end;
      }
      if (cursor < original.length) {
        fragment.appendChild(doc.createTextNode(original.slice(cursor)));
      }
      if (node.parentNode) {
        node.parentNode.replaceChild(fragment, node);
      }
    }

    const activeIdx = marks.length > 0 ? focusFindMark(marks, 0) : -1;
    return {
      query,
      total: marks.length,
      activeIndex: activeIdx >= 0 ? activeIdx + 1 : 0,
      marks,
    };
  }

  /* ==================== Sugestão 1 e 3: Índice, Citação Cirúrgica, Conexões e Histórico ==================== */

  const HEADING_LINE_RE =
    /^(LIVRO|PARTE|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O|ANEXO)\b(?:\s+([IVXLCDM]+|\d+[º°]?|ÚNICO|UNICO|[A-Z]{1,2}))?(?:\s*[-–—:]\s*(.*))?$/i;
  const ARTICLE_START_RE = /^Art\.?\s*0*(\d+(?:\.\d{3})*(?:-[A-Za-z]+)?)\s*[º°.]?\s*(.*)$/i;
  const PARAGRAPH_START_RE = /^(?:§\s*0*(\d+(?:-[A-Za-z]+)?)\s*[º°.]?|Par[áa]grafo\s+[uú]nico\.?)\s*(.*)$/i;
  const INCISO_START_RE = /^([IVXLCDM]+(?:-[A-Za-z]+)?)\s*[-–—.]\s+(.*)$/;
  const ALINEA_START_RE = /^([a-z]{1,2})\)\s+(.*)$/;

  const HIST_REVOKED_TEXT_RE =
    /\(\s*(?:revogad[oa]s?|suprimid[oa]s?|vetad[oa]s?|tornad[oa]s?\s+sem\s+efeito|sem\s+efeito)\b/i;
  const HIST_ALTERED_TEXT_RE =
    /\(\s*(?:reda[çc][ãa]o\s+dada|nova\s+reda[çc][ãa]o|alterad[oa]s?|renumerad[oa]s?|revigorad[oa]s?)\b/i;
  const HIST_INCLUDED_TEXT_RE = /\(\s*(?:inclu[íi]d[oa]s?|acrescid[oa]s?|acrescentad[oa]s?)\b/i;
  const HIST_VIDE_START_RE = /^(?:ℹ️\s*)?vide\b/i;
  const LINK_ALTERADORA_BEFORE_RE =
    /(?:reda[çc][ãa]o\s+dada|nova\s+reda[çc][ãa]o|inclu[íi]d[oa]s?|alterad[oa]s?|acrescid[oa]s?|acrescentad[oa]s?|revogad[oa]s?|suprimid[oa]s?|renumerad[oa]s?|revigorad[oa]s?)\s+pel[oa]\s*$/i;
  const NORM_LABEL_HINT_RE =
    /\b(?:resolu[çc][ãa]o|portaria|provimento|lei|decreto|constitui[çc][ãa]o|c[óo]digo|emenda|instru[çc][ãa]o|ato|regimento|regulamento|medida\s+provis[óo]ria|port\.|res\.|lc\b|cf\/|ritre)\b/i;
  const NORM_EXTERNAL_HOST_RE =
    /(?:^|\.)(?:planalto\.gov\.br|tse\.jus\.br|cnj\.jus\.br|camara\.leg\.br|senado\.leg\.br|stf\.jus\.br|stj\.jus\.br)$/i;

  function getCleanElementTextWithoutUi(el) {
    if (!el) return "";
    if (typeof el.cloneNode === "function" && el.querySelector && el.querySelector(`.${ART_CITE_BTN_CLASS}`)) {
      const clone = el.cloneNode(true);
      const btns = clone.querySelectorAll(`.${ART_CITE_BTN_CLASS}`);
      for (const b of btns) {
        if (b.parentNode) b.parentNode.removeChild(b);
      }
      return cleanBlockText(clone);
    }
    return cleanBlockText(el);
  }

  function hasLineThroughStyle(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === "S" || tag === "DEL" || tag === "STRIKE") return true;
    const inlineStyle = typeof el.getAttribute === "function" ? el.getAttribute("style") || "" : "";
    return /text-decoration[^;]*line-through/i.test(inlineStyle);
  }

  function isNodeInsideStruck(node, stopAt) {
    let cur = node && node.nodeType === 1 ? node : node && node.parentElement;
    while (cur && cur !== stopAt) {
      if (hasLineThroughStyle(cur)) return true;
      cur = cur.parentElement;
    }
    return Boolean(stopAt && hasLineThroughStyle(stopAt));
  }

  function isBlockStruckThrough(el) {
    if (!el) return false;
    if (hasLineThroughStyle(el)) return true;
    const doc = el.ownerDocument;
    if (!doc || typeof doc.createTreeWalker !== "function") return false;
    const showText = typeof NodeFilter !== "undefined" ? NodeFilter.SHOW_TEXT : 4;
    const walker = doc.createTreeWalker(el, showText);
    let hasVisibleText = false;
    let struckChars = 0;
    let totalChars = 0;
    let cur = walker.nextNode();
    while (cur) {
      const parent = cur.parentElement;
      if (parent && parent.closest && parent.closest(`.${ART_CITE_BTN_CLASS}`)) {
        cur = walker.nextNode();
        continue;
      }
      const txt = (cur.nodeValue || "").replace(/[\u00a0\u200b\ufeff\s]+/g, "");
      if (txt.length > 0) {
        hasVisibleText = true;
        totalChars += txt.length;
        if (isNodeInsideStruck(cur, el)) {
          struckChars += txt.length;
        }
      }
      cur = walker.nextNode();
    }
    if (!hasVisibleText) return false;
    return struckChars / totalChars >= 0.72;
  }

  function normalizeArtKey(rawNum) {
    const cleaned = String(rawNum || "")
      .replace(/^art(?:igo)?\.?\s*/i, "")
      .replace(/[º°.\s]+$/g, "")
      .trim();
    const m = cleaned.match(/^0*(\d+(?:\.\d{3})*)(?:\s*-\s*([A-Za-z]+))?/);
    if (!m) return "";
    const digits = String(Number.parseInt(m[1].replace(/\./g, ""), 10));
    const suffix = m[2] ? `-${m[2].toLowerCase()}` : "";
    return `${digits}${suffix}`;
  }

  function formatArtDisplay(artKey) {
    const m = String(artKey || "").match(/^(\d+)(-[a-z]+)?$/i);
    if (!m) return artKey ? `Art. ${artKey}` : "";
    const num = Number.parseInt(m[1], 10);
    const suffix = m[2] ? m[2].toUpperCase() : "";
    if (num >= 1 && num <= 9 && !suffix) return `Art. ${num}º`;
    const formatted = String(num).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `Art. ${formatted}${suffix}`;
  }

  function headingLevelFromKind(kind) {
    const k = String(kind || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    if (k === "LIVRO" || k === "PARTE") return 1;
    if (k === "TITULO" || k === "ANEXO") return 2;
    if (k === "CAPITULO") return 3;
    if (k === "SECAO") return 4;
    if (k === "SUBSECAO") return 5;
    return 3;
  }

  function isLikelyHeadingSubtitle(el, text) {
    if (!el || !text || text.length > 170) return false;
    if (HEADING_LINE_RE.test(text)) return false;
    if (ARTICLE_START_RE.test(text) || PARAGRAPH_START_RE.test(text)) return false;
    if (INCISO_START_RE.test(text) || ALINEA_START_RE.test(text)) return false;
    if (HIST_VIDE_START_RE.test(text)) return false;
    if (el.classList && el.classList.contains("callout")) return false;
    const letters = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
    if (letters.length < 3) return false;
    const upper = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, "").length;
    return upper / letters.length >= 0.72;
  }

  function getNormBodyBlocks(doc) {
    if (!doc || typeof doc.querySelector !== "function") return { corpo: null, blocks: [] };
    const corpo =
      doc.querySelector("#texto-conteudo .leg-compilada-corpo") ||
      doc.querySelector(".leg-compilada-corpo") ||
      doc.querySelector("#texto-conteudo.leg-compilada-ato");
    if (!corpo) return { corpo: null, blocks: [] };

    const rawBlocks = [];
    const directChildren = Array.from(corpo.children || []);
    for (const child of directChildren) {
      if (!child || child.nodeType !== 1) continue;
      if (child.id === DEVICE_BAR_ID || child.id === GUIDE_ELEMENT_ID) continue;
      if (child.classList && (child.classList.contains("btn-group") || child.classList.contains("leg-compilada-topo"))) {
        continue;
      }
      const tag = child.tagName;
      if (tag === "P" || tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4" || tag === "H5" || tag === "H6" || tag === "BLOCKQUOTE") {
        rawBlocks.push(child);
      } else if (tag === "UL" || tag === "OL") {
        const lis = Array.from(child.querySelectorAll("li"));
        for (const li of lis) rawBlocks.push(li);
      } else if (tag === "DIV") {
        const inner = Array.from(child.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li"));
        if (inner.length > 0) {
          for (const item of inner) rawBlocks.push(item);
        } else {
          rawBlocks.push(child);
        }
      }
    }
    return { corpo, blocks: rawBlocks };
  }

  function formatShortDeviceLabel(device) {
    if (!device) return "";
    const parts = [];
    if (device.artKey) {
      parts.push(formatArtDisplay(device.artKey).replace(/^Art\./, "art."));
    }
    if (device.paragraph) {
      parts.push(device.paragraph);
    }
    if (device.inciso) {
      parts.push(device.inciso);
    }
    if (device.alinea) {
      parts.push(`"${device.alinea}"`);
    }
    return parts.join(", ");
  }

  function classifyNormBlock(el) {
    const text = getCleanElementTextWithoutUi(el);
    if (!text) return { kind: "empty", text: "" };
    const struck = isBlockStruckThrough(el);
    const artMatch = text.match(ARTICLE_START_RE);
    if (artMatch) {
      return {
        kind: "article",
        artKey: normalizeArtKey(artMatch[1]),
        text,
        struck,
      };
    }
    const parMatch = text.match(PARAGRAPH_START_RE);
    if (parMatch) {
      const label = parMatch[1]
        ? (() => {
            const pNum = Number.parseInt(parMatch[1], 10);
            const suffix = parMatch[1].includes("-")
              ? parMatch[1].slice(parMatch[1].indexOf("-")).toUpperCase()
              : "";
            return pNum >= 1 && pNum <= 9 && !suffix ? `§ ${pNum}º` : `§ ${pNum}${suffix}`;
          })()
        : "parágrafo único";
      return { kind: "paragraph", paragraph: label, text, struck };
    }
    const incMatch = text.match(INCISO_START_RE);
    if (incMatch) {
      return { kind: "inciso", inciso: incMatch[1].toUpperCase(), text, struck };
    }
    const alMatch = text.match(ALINEA_START_RE);
    if (alMatch) {
      return { kind: "alinea", alinea: alMatch[1].toLowerCase(), text, struck };
    }
    return { kind: "other", text, struck };
  }

  /**
   * Reconstrói a hierarquia completa do dispositivo (art., §, inciso, alínea)
   * a partir de qualquer bloco ou seleção no corpo da norma.
   */
  function extractDeviceContextForElement(targetEl, doc, selectionText = "") {
    if (!targetEl || !doc) return null;
    const { corpo, blocks } = getNormBodyBlocks(doc);
    if (!corpo || blocks.length === 0) return null;

    let blockEl = targetEl.nodeType === 1 ? targetEl : targetEl.parentElement;
    while (blockEl && blockEl !== corpo && !blocks.includes(blockEl)) {
      blockEl = blockEl.parentElement;
    }
    const idx = blocks.indexOf(blockEl);
    if (idx === -1) return null;

    const current = classifyNormBlock(blockEl);
    const result = {
      nodeId: blockEl.dataset?.treCeNodeId || "",
      artKey: "",
      article: "",
      paragraph: "",
      inciso: "",
      alinea: "",
      fragmentText: "",
      fragmentPrefix: "",
      shortLabel: "",
    };

    const cleanSel = String(selectionText || "").replace(/[\u00a0\u200b\ufeff]/g, " ").replace(/\s+/g, " ").trim();
    result.fragmentText = cleanSel.length >= 6 && cleanSel.length <= 96 ? cleanSel : current.text.slice(0, 96);

    if (current.kind === "article") {
      result.artKey = current.artKey;
      result.article = current.artKey;
    } else if (current.kind === "paragraph") {
      result.paragraph = current.paragraph;
    } else if (current.kind === "inciso") {
      result.inciso = current.inciso;
    } else if (current.kind === "alinea") {
      result.alinea = current.alinea;
    }

    if (!result.artKey) {
      let needInciso = current.kind === "alinea";
      let needParagraph = current.kind === "alinea" || current.kind === "inciso" || current.kind === "other";

      for (let i = idx - 1; i >= 0; i -= 1) {
        const info = classifyNormBlock(blocks[i]);
        if (info.kind === "empty") continue;
        if (info.struck && !current.struck) continue;

        if (info.kind === "article") {
          result.artKey = info.artKey;
          result.article = info.artKey;
          break;
        }
        if (info.kind === "inciso" && needInciso && !result.inciso) {
          result.inciso = info.inciso;
          needInciso = false;
          continue;
        }
        if (info.kind === "paragraph" && needParagraph && !result.paragraph) {
          result.paragraph = info.paragraph;
          needParagraph = false;
          needInciso = false;
        }
      }
    }

    // Se for subdispositivo genérico (ex. "§ 1º" ou "I –"), usa o texto limpo da própria linha como fragmento
    // para que o Text Fragment do Chrome/Edge acerte precisamente o dispositivo.
    result.shortLabel = formatShortDeviceLabel(result);
    return result;
  }

  function injectArticleCiteButton(doc, el, articleEntry) {
    if (!doc || !el || !articleEntry || typeof doc.createElement !== "function") return;
    const existing = el.querySelector && el.querySelector(`.${ART_CITE_BTN_CLASS}`);
    if (existing) {
      existing.dataset.treCeArtNodeId = articleEntry.id;
      return;
    }
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = ART_CITE_BTN_CLASS;
    btn.dataset.treCeArtNodeId = articleEntry.id;
    btn.textContent = "§";
    const label = `Copiar citação com link direto para ${articleEntry.artDisplay} (Shift+clique para inserir no editor)`;
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.setAttribute("data-tre-ce-ignore", "true");
    el.appendChild(btn);
  }

  /**
   * Extrai a estrutura navegável (Títulos, Capítulos, Seções e Artigos) do corpo da norma,
   * tagueia os nós para salto rápido e injeta o botão discreto de citação cirúrgica em cada artigo.
   */
  function extractNormOutline(doc) {
    const { corpo, blocks } = getNormBodyBlocks(doc);
    if (!corpo || blocks.length === 0) {
      return { headings: [], articles: [] };
    }

    const headings = [];
    const articlesByKey = new Map();
    const articleOrder = [];
    let nodeCounter = 0;

    for (let i = 0; i < blocks.length; i += 1) {
      const el = blocks[i];
      const text = getCleanElementTextWithoutUi(el);
      if (!text) continue;
      const struck = isBlockStruckThrough(el);

      const hMatch = text.match(HEADING_LINE_RE);
      if (hMatch && !struck) {
        const nodeId = `h-${nodeCounter}`;
        nodeCounter += 1;
        el.dataset.treCeNodeId = nodeId;

        const kind = hMatch[1];
        const num = hMatch[2] ? ` ${hMatch[2]}` : "";
        let subtitle = (hMatch[3] || "").trim();

        if (!subtitle && i + 1 < blocks.length) {
          const nextEl = blocks[i + 1];
          const nextText = getCleanElementTextWithoutUi(nextEl);
          if (!isBlockStruckThrough(nextEl) && isLikelyHeadingSubtitle(nextEl, nextText)) {
            subtitle = nextText;
            i += 1;
          }
        }

        headings.push({
          id: nodeId,
          level: headingLevelFromKind(kind),
          label: `${kind.toUpperCase()}${num.toUpperCase()}`,
          subtitle,
        });
        continue;
      }

      const aMatch = text.match(ARTICLE_START_RE);
      if (aMatch) {
        const artKey = normalizeArtKey(aMatch[1]);
        if (!artKey) continue;
        const nodeId = `a-${nodeCounter}`;
        nodeCounter += 1;
        el.dataset.treCeNodeId = nodeId;
        el.dataset.treCeArtKey = artKey;
        const isRevoked = struck || (HIST_REVOKED_TEXT_RE.test(text) && aMatch[2].trim().length < 40);
        el.dataset.treCeRevoked = isRevoked ? "true" : "false";

        const artDisplay = formatArtDisplay(artKey);
        const bodyPreview = (aMatch[2] || "").replace(/\s+/g, " ").trim().slice(0, 96);
        const entry = {
          id: nodeId,
          artKey,
          artDisplay,
          preview: bodyPreview,
          revoked: isRevoked,
          fragmentText: text.slice(0, 96),
          _el: el,
        };

        const prev = articlesByKey.get(artKey);
        if (!prev) {
          articlesByKey.set(artKey, entry);
          articleOrder.push(artKey);
        } else if (prev.revoked && !entry.revoked) {
          // Substitui versão tachada anterior pela redação vigente do mesmo artigo
          articlesByKey.set(artKey, entry);
        }
      }
    }

    const articles = [];
    for (const key of articleOrder) {
      const entry = articlesByKey.get(key);
      if (!entry) continue;
      if (entry._el) {
        injectArticleCiteButton(doc, entry._el, entry);
      }
      articles.push({
        id: entry.id,
        artKey: entry.artKey,
        artDisplay: entry.artDisplay,
        preview: entry.preview,
        revoked: entry.revoked,
        fragmentText: entry.fragmentText,
      });
    }

    return { headings, articles };
  }

  function canonicalizeLinkHrefForDedupe(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.hostname.toLowerCase() === "tre-ce.jus.br") {
        parsed.hostname = "www.tre-ce.jus.br";
      }
      const pathLower = parsed.pathname.toLowerCase();
      if (
        (parsed.hostname.toLowerCase() === "www.tre-ce.jus.br") &&
        (pathLower === LEGISLACAO_COMPILADA_PREFIX || pathLower.startsWith(`${LEGISLACAO_COMPILADA_PREFIX}/`))
      ) {
        parsed.hash = "";
        parsed.search = "";
        parsed.pathname = parsed.pathname.replace(/\/+$/, "");
      }
      return parsed.href;
    } catch {
      return rawUrl;
    }
  }

  function classifyConnectionLinkRole(anchor, resolvedUrl) {
    const inRef = Boolean(anchor.closest && anchor.closest(".leg-compilada-referencia"));
    if (inRef) return "referencia";

    const block = anchor.closest ? anchor.closest("p, li, div.leg-compilada-vide, blockquote, td") : null;
    const blockText = block ? getCleanElementTextWithoutUi(block) : "";
    const anchorText = cleanBlockText(anchor);

    // Captura texto imediatamente anterior ao link dentro do bloco para distinguir alteradora de norma citada no mesmo parágrafo
    let beforeText = "";
    if (block && anchorText) {
      const pos = blockText.indexOf(anchorText);
      if (pos > 0) {
        beforeText = blockText.slice(Math.max(0, pos - 72), pos);
      }
    }

    if (beforeText && LINK_ALTERADORA_BEFORE_RE.test(beforeText.trim())) {
      return "alteradora";
    }
    if (
      beforeText &&
      /\(\s*(?:reda[çc][ãa]o|inclu[íi]d|alterad|acrescid|revogad|suprimid|renumerad|revigorad)[^)]*$/i.test(beforeText)
    ) {
      return "alteradora";
    }

    const inVideBlock = Boolean(
      (anchor.closest && anchor.closest(".leg-compilada-vide, .callout")) ||
        HIST_VIDE_START_RE.test(blockText) ||
        /\bvide\b[^.;]{0,40}$/i.test(beforeText)
    );
    if (inVideBlock) {
      if (isSameSidePanelNavigationUrl(resolvedUrl) || NORM_LABEL_HINT_RE.test(anchorText)) {
        return "vide";
      }
      return "referencia";
    }

    if (isSameSidePanelNavigationUrl(resolvedUrl)) {
      return "citada";
    }

    try {
      const host = new URL(resolvedUrl).hostname.toLowerCase();
      if (NORM_EXTERNAL_HOST_RE.test(host) || NORM_LABEL_HINT_RE.test(anchorText)) {
        return "citada";
      }
    } catch {
      // ignora
    }

    return "referencia";
  }

  const CONNECTION_ROLE_RANK = { alteradora: 0, vide: 1, citada: 2, referencia: 3 };

  /**
   * Extrai todas as normas e referências conectadas no HTML da norma aberta (Raio-X Normativo).
   */
  function extractNormConnections(doc, pageUrl) {
    if (!doc || typeof doc.querySelector !== "function") return [];
    const root = doc.querySelector("#texto-conteudo") || doc.body;
    if (!root || typeof root.querySelectorAll !== "function") return [];

    const selfCanon = canonicalizeLinkHrefForDedupe(pageUrl || "");
    const links = Array.from(root.querySelectorAll("a[href]"));
    const byUrl = new Map();

    for (const anchor of links) {
      if (anchor.closest && anchor.closest(`.btn-group, #ferramentas-painel, #${DEVICE_BAR_ID}`)) {
        continue;
      }
      const rawHref = (anchor.getAttribute("href") || "").trim();
      if (!rawHref || rawHref.startsWith("#") || /^(?:javascript|mailto|tel):/i.test(rawHref)) {
        continue;
      }

      const resolved = resolveExternalHttpUrl(rawHref, pageUrl || "https://www.tre-ce.jus.br/legislacao/compilada/");
      if (!resolved) continue;

      const canon = canonicalizeLinkHrefForDedupe(resolved);
      if (selfCanon && canon === selfCanon) continue;

      const anchorText = cleanBlockText(anchor);
      const titleAttr = (anchor.getAttribute("title") || "").replace(/^Link:\s*/i, "").trim();
      const candidateLabel = anchorText || titleAttr || "";
      if (!candidateLabel || candidateLabel.length < 2) continue;

      const role = classifyConnectionLinkRole(anchor, resolved);
      const block = anchor.closest ? anchor.closest("p, li, div.leg-compilada-vide, div.leg-compilada-referencia") : null;
      const context = block ? getCleanElementTextWithoutUi(block).slice(0, 140) : "";
      const firstNodeId = (block && block.dataset && block.dataset.treCeNodeId) || "";

      const existing = byUrl.get(canon);
      if (!existing) {
        byUrl.set(canon, {
          url: canon,
          label: candidateLabel,
          role,
          count: 1,
          context,
          firstNodeId,
        });
      } else {
        existing.count += 1;
        if ((CONNECTION_ROLE_RANK[role] ?? 9) < (CONNECTION_ROLE_RANK[existing.role] ?? 9)) {
          existing.role = role;
        }
        // Prefere rótulo que mencione explicitamente o tipo/número da norma (ex.: "Resolução TRE-CE nº 1.083/2025" sobre "Regulamento")
        const currHasNum = /\d+\/\d{4}/.test(existing.label);
        const nextHasNum = /\d+\/\d{4}/.test(candidateLabel);
        if (!currHasNum && nextHasNum) {
          existing.label = candidateLabel;
        } else if (currHasNum === nextHasNum && candidateLabel.length > existing.label.length && candidateLabel.length <= 72) {
          existing.label = candidateLabel;
        }
        if (!existing.firstNodeId && firstNodeId) {
          existing.firstNodeId = firstNodeId;
        }
      }
    }

    return Array.from(byUrl.values());
  }

  /**
   * Marca de forma idempotente e não destrutiva (apenas classes CSS) os blocos históricos da norma:
   * - Revogados / tachados
   * - Alterados ("Redação dada pela...", "Alterado pela...")
   * - Incluídos ("Incluído pela...", "Acrescido pela...")
   * - Notas Vide (.leg-compilada-vide, p.callout, "Vide ...")
   */
  function annotateNormHistory(doc) {
    const counts = { revoked: 0, altered: 0, included: 0, vide: 0, total: 0 };
    if (!doc || typeof doc.querySelector !== "function") return counts;

    const root = doc.querySelector("#texto-conteudo") || doc.body;
    if (!root) return counts;

    const markedBlocks = new Set();

    // 1. Blocos Vide explícitos fora ou dentro do corpo
    const explicitVides = Array.from(root.querySelectorAll(".leg-compilada-vide, .leg-compilada-corpo p.callout"));
    for (const el of explicitVides) {
      if (!hasMeaningfulContent(el)) continue;
      el.classList.add(HIST_VIDE_CLASS);
      markedBlocks.add(el);
      counts.vide += 1;
    }

    // 2. Blocos do corpo da norma
    const { blocks } = getNormBodyBlocks(doc);
    for (const el of blocks) {
      if (markedBlocks.has(el)) continue;
      const text = getCleanElementTextWithoutUi(el);
      if (!text) continue;

      if (HIST_VIDE_START_RE.test(text)) {
        el.classList.add(HIST_VIDE_CLASS);
        markedBlocks.add(el);
        counts.vide += 1;
        continue;
      }

      const struck = isBlockStruckThrough(el);
      if (struck || HIST_REVOKED_TEXT_RE.test(text)) {
        el.classList.add(HIST_REVOKED_CLASS);
        markedBlocks.add(el);
        counts.revoked += 1;
        continue;
      }

      if (HIST_INCLUDED_TEXT_RE.test(text)) {
        el.classList.add(HIST_INCLUDED_CLASS);
        markedBlocks.add(el);
        counts.included += 1;
        continue;
      }

      if (HIST_ALTERED_TEXT_RE.test(text)) {
        el.classList.add(HIST_ALTERED_CLASS);
        markedBlocks.add(el);
        counts.altered += 1;
      }
    }

    // 3. Trechos tachados parciais inline dentro de parágrafos ainda vigentes
    const inlineStruck = Array.from(
      root.querySelectorAll('.leg-compilada-corpo s, .leg-compilada-corpo del, .leg-compilada-corpo strike, .leg-compilada-corpo [style*="line-through"]')
    );
    for (const el of inlineStruck) {
      const parentBlock = el.closest ? el.closest("p, li") : null;
      if (parentBlock && parentBlock.classList.contains(HIST_REVOKED_CLASS)) continue;
      if (cleanBlockText(el).length > 0) {
        el.classList.add(HIST_REVOKED_CLASS);
      }
    }

    counts.total = counts.revoked + counts.altered + counts.included + counts.vide;
    return counts;
  }

  let jumpFlashTimer = null;

  function jumpToOutlineNode(doc, { nodeId = "", artQuery = "" } = {}) {
    if (!doc || typeof doc.querySelector !== "function") {
      return { found: false, label: "", nodeId: "" };
    }

    let target = null;
    if (nodeId) {
      target = doc.querySelector(`[data-tre-ce-node-id="${String(nodeId).replace(/"/g, "")}"]`);
    }

    if (!target && artQuery) {
      const key = normalizeArtKey(artQuery);
      if (key) {
        const candidates = Array.from(doc.querySelectorAll("[data-tre-ce-art-key]"));
        target =
          candidates.find((el) => el.dataset.treCeArtKey === key && el.dataset.treCeRevoked !== "true") ||
          candidates.find((el) => el.dataset.treCeArtKey === key) ||
          candidates.find((el) => (el.dataset.treCeArtKey || "").startsWith(key) && el.dataset.treCeRevoked !== "true") ||
          candidates.find((el) => (el.dataset.treCeArtKey || "").startsWith(key)) ||
          null;
      }
    }

    if (!target) {
      return { found: false, label: "", nodeId: "" };
    }

    const prevFlashed = doc.querySelectorAll(`.${JUMP_FLASH_CLASS}`);
    for (const el of prevFlashed) el.classList.remove(JUMP_FLASH_CLASS);

    target.classList.add(JUMP_FLASH_CLASS);
    if (typeof target.scrollIntoView === "function") {
      try {
        target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      } catch {
        target.scrollIntoView();
      }
    }

    if (jumpFlashTimer) clearTimeout(jumpFlashTimer);
    jumpFlashTimer = setTimeout(() => {
      target.classList.remove(JUMP_FLASH_CLASS);
    }, 1800);

    const artKey = target.dataset?.treCeArtKey || "";
    const label = artKey ? formatArtDisplay(artKey) : getCleanElementTextWithoutUi(target).slice(0, 60);
    return {
      found: true,
      label,
      nodeId: target.dataset?.treCeNodeId || "",
    };
  }

  function analyzeNormDocument(doc, pageUrl) {
    const meta = extractNormMetadata(doc);
    if (!meta.isNormPage) {
      return {
        isNormPage: false,
        headings: [],
        articles: [],
        connections: [],
        historyCounts: { revoked: 0, altered: 0, included: 0, vide: 0, total: 0 },
      };
    }
    const outline = extractNormOutline(doc);
    const historyCounts = annotateNormHistory(doc);
    const connections = extractNormConnections(doc, pageUrl);
    return {
      isNormPage: true,
      headings: outline.headings,
      articles: outline.articles,
      connections,
      historyCounts,
    };
  }

  function notifyParentNormAnalysis(win, extOrigin) {
    if (!win || !win.parent || typeof win.parent.postMessage !== "function") return null;
    const analysis = analyzeNormDocument(win.document, win.location && win.location.href);
    try {
      win.parent.postMessage(
        {
          type: NORM_ANALYSIS_MESSAGE_TYPE,
          url: win.location && win.location.href ? win.location.href : "",
          ...analysis,
        },
        extOrigin
      );
    } catch {
      // ignora
    }
    return analysis;
  }

  function requestParentCiteDevice(win, extOrigin, mode, device) {
    if (!win || !win.parent || typeof win.parent.postMessage !== "function" || !device) return false;
    try {
      win.parent.postMessage(
        {
          type: CITE_DEVICE_MESSAGE_TYPE,
          mode: mode === "insert" ? "insert" : "copy",
          device: {
            ...device,
            baseUrl: win.location && win.location.href ? win.location.href : "",
          },
        },
        extOrigin
      );
      return true;
    } catch {
      return false;
    }
  }

  function bindDeviceCitationInteractions(win, extOrigin) {
    if (!win || !win.document || typeof win.document.addEventListener !== "function") return;
    let activeDevice = null;

    const removeBar = () => {
      activeDevice = null;
      const bar = win.document.getElementById ? win.document.getElementById(DEVICE_BAR_ID) : null;
      if (bar && bar.parentNode) {
        bar.parentNode.removeChild(bar);
      }
    };

    const showDeviceBar = (device) => {
      if (!win.document.body || typeof win.document.createElement !== "function") return;
      activeDevice = device;
      let bar = win.document.getElementById(DEVICE_BAR_ID);
      if (!bar) {
        bar = win.document.createElement("div");
        bar.id = DEVICE_BAR_ID;
        bar.className = "tre-ce-device-bar";
        bar.setAttribute("role", "region");
        bar.setAttribute("aria-label", "Citação cirúrgica do dispositivo selecionado");
        bar.setAttribute("data-tre-ce-ignore", "true");

        const labelEl = win.document.createElement("span");
        labelEl.className = "tre-ce-device-bar-label";
        labelEl.dataset.role = "label";

        const actionsEl = win.document.createElement("div");
        actionsEl.className = "tre-ce-device-bar-actions";

        const copyBtn = win.document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "tre-ce-device-bar-btn tre-ce-device-bar-copy";
        copyBtn.textContent = "Copiar link";
        copyBtn.title = "Copiar citação com link direto para este dispositivo";
        copyBtn.addEventListener("mousedown", (e) => e.preventDefault());
        copyBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (activeDevice) {
            requestParentCiteDevice(win, extOrigin, "copy", activeDevice);
          }
          removeBar();
        });

        const insertBtn = win.document.createElement("button");
        insertBtn.type = "button";
        insertBtn.className = "tre-ce-device-bar-btn tre-ce-device-bar-insert";
        insertBtn.textContent = "Inserir";
        insertBtn.title = "Inserir citação com link direto no editor ativo (SEI, Word, Docs, Copilot)";
        insertBtn.addEventListener("mousedown", (e) => e.preventDefault());
        insertBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (activeDevice) {
            requestParentCiteDevice(win, extOrigin, "insert", activeDevice);
          }
          removeBar();
        });

        const closeBtn = win.document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "tre-ce-device-bar-close";
        closeBtn.textContent = "×";
        closeBtn.setAttribute("aria-label", "Fechar barra de citação");
        closeBtn.addEventListener("mousedown", (e) => e.preventDefault());
        closeBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeBar();
        });

        actionsEl.append(copyBtn, insertBtn, closeBtn);
        bar.append(labelEl, actionsEl);
        win.document.body.appendChild(bar);
      }

      const labelEl = bar.querySelector('[data-role="label"]');
      if (labelEl) {
        labelEl.textContent = device.shortLabel || "Trecho selecionado";
      }
    };

    // Clique no botão inline "§" ao lado de cada artigo
    win.document.addEventListener(
      "click",
      (event) => {
        const citeBtn =
          event.target && typeof event.target.closest === "function"
            ? event.target.closest(`.${ART_CITE_BTN_CLASS}`)
            : null;
        if (!citeBtn) return;
        event.preventDefault();
        event.stopPropagation();
        const block = citeBtn.parentElement;
        const device = extractDeviceContextForElement(block, win.document);
        if (device) {
          requestParentCiteDevice(win, extOrigin, event.shiftKey ? "insert" : "copy", device);
        }
      },
      true
    );

    // Barra flutuante de citação cirúrgica ao selecionar parágrafo, inciso, alínea ou trecho da norma
    let selTimer = null;
    const handleSelectionUpdate = () => {
      if (selTimer) clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        const sel = typeof win.getSelection === "function" ? win.getSelection() : null;
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          removeBar();
          return;
        }
        const selectedText = String(sel.toString() || "").replace(/[\u00a0\u200b\ufeff]/g, " ").replace(/\s+/g, " ").trim();
        if (selectedText.length < 2) {
          removeBar();
          return;
        }
        const anchorNode = sel.anchorNode;
        const anchorEl = anchorNode && anchorNode.nodeType === 1 ? anchorNode : anchorNode && anchorNode.parentElement;
        if (!anchorEl || (anchorEl.closest && anchorEl.closest(`#${DEVICE_BAR_ID}`))) {
          return;
        }
        const device = extractDeviceContextForElement(anchorEl, win.document, selectedText);
        if (device && (device.shortLabel || selectedText.length >= 8)) {
          showDeviceBar(device);
        } else {
          removeBar();
        }
      }, 90);
    };

    win.document.addEventListener("mouseup", handleSelectionUpdate, { passive: true });
    win.document.addEventListener("keyup", handleSelectionUpdate, { passive: true });
    win.document.addEventListener("selectionchange", handleSelectionUpdate, { passive: true });
  }

  function notifyParentPageInfo(win, extOrigin) {
    if (!win || !win.parent || typeof win.parent.postMessage !== "function") return;
    try {
      const meta = extractNormMetadata(win.document);
      win.parent.postMessage(
        {
          type: READER_MESSAGE_TYPE,
          url: win.location.href,
          pageTitle: meta.pageTitle,
          isNormPage: meta.isNormPage,
          normTitle: meta.normTitle,
          ementa: meta.ementa,
        },
        extOrigin
      );
    } catch {
      // ignora caso parent não esteja disponível
    }
  }

  function requestParentOpenExternal(win, extOrigin, url) {
    if (!win || !win.parent || typeof win.parent.postMessage !== "function") return false;
    try {
      win.parent.postMessage(
        {
          type: OPEN_EXTERNAL_MESSAGE_TYPE,
          url,
        },
        extOrigin
      );
      return true;
    } catch {
      return false;
    }
  }

  function handleDocumentLinkClick(event, win, extOrigin) {
    if (!event || event.defaultPrevented) return false;
    const anchor =
      event.target && typeof event.target.closest === "function"
        ? event.target.closest("a[href]")
        : null;
    if (!anchor) return false;

    const rawHref = (anchor.getAttribute("href") || "").trim();
    if (!rawHref || rawHref.startsWith("#") || /^(?:javascript|mailto|tel):/i.test(rawHref)) {
      return false;
    }

    const baseHref = win.location && win.location.href ? win.location.href : "https://www.tre-ce.jus.br/legislacao/compilada/";
    if (isSameSidePanelNavigationUrl(rawHref, baseHref)) {
      if ((anchor.getAttribute("target") || "").trim().toLowerCase() === "_blank") {
        anchor.setAttribute("target", "_self");
      }
      return false;
    }

    const externalUrl = resolveExternalHttpUrl(rawHref, baseHref);
    if (!externalUrl) return false;

    event.preventDefault();
    event.stopPropagation();
    requestParentOpenExternal(win, extOrigin, externalUrl);
    return true;
  }

  function bindReadingGuideTracking(win) {
    if (!win || !win.document || typeof win.document.addEventListener !== "function") return;
    let rafId = 0;
    let lastY = -100;

    const updatePosition = () => {
      rafId = 0;
      const guide = win.document.getElementById ? win.document.getElementById(GUIDE_ELEMENT_ID) : null;
      if (!guide) return;
      const half = (guide.offsetHeight || 34) / 2;
      const y = Math.max(0, lastY - half);
      guide.style.transform = `translateY(${Math.round(y)}px)`;
      guide.classList.add("is-visible");
    };

    const onPointerMove = (event) => {
      if (!win.document.documentElement?.classList.contains(GUIDE_CLASS)) return;
      if (typeof event.clientY !== "number") return;
      lastY = event.clientY;
      if (!rafId && typeof win.requestAnimationFrame === "function") {
        rafId = win.requestAnimationFrame(updatePosition);
      } else if (!rafId) {
        updatePosition();
      }
    };

    const onPointerLeave = () => {
      const guide = win.document.getElementById ? win.document.getElementById(GUIDE_ELEMENT_ID) : null;
      if (guide) guide.classList.remove("is-visible");
    };

    win.document.addEventListener("pointermove", onPointerMove, { passive: true });
    win.document.addEventListener("pointerleave", onPointerLeave, { passive: true });
  }

  function activateSidePanelReader(win, extUrlOrOrigin) {
    if (!win || !win.document) return false;
    if (!isInsideExtensionSidePanelFrame(win, extUrlOrOrigin)) return false;
    if (!isHtmlDocument(win.document)) return false;

    const extOrigin = normalizeOrigin(extUrlOrOrigin);
    if (win.document.documentElement) {
      win.document.documentElement.classList.add(READER_CLASS);
      win.document.documentElement.classList.toggle(
        HOME_CLASS,
        isLegislacaoHomeUrl(win.location && win.location.href)
      );
    }

    loadStoredPreferences(win.document);
    bindReadingGuideTracking(win);
    bindDeviceCitationInteractions(win, extOrigin);

    const onReady = () => {
      if (win.document.documentElement) {
        win.document.documentElement.classList.add(READER_CLASS);
        const isHome =
          isLegislacaoHomeUrl(win.location && win.location.href) ||
          Boolean(win.document.querySelector && win.document.querySelector("#texto-conteudo.leg-compilada"));
        win.document.documentElement.classList.toggle(HOME_CLASS, isHome);
        if (win.document.documentElement.classList.contains(GUIDE_CLASS)) {
          syncReadingGuideElement(win.document, true);
        }
      }
      collapseEmptyNormBlocks(win.document);
      rewriteInternalNormLinks(win.document, win.location.href);
      notifyParentPageInfo(win, extOrigin);
      notifyParentNormAnalysis(win, extOrigin);
    };

    if (win.document.readyState === "loading") {
      win.document.addEventListener("DOMContentLoaded", onReady, { once: true });
    } else {
      onReady();
    }

    // Intercepta cliques em links (inclusive inseridos dinamicamente pela aba Busca)
    win.document.addEventListener(
      "click",
      (event) => {
        handleDocumentLinkClick(event, win, extOrigin);
      },
      true
    );

    const findState = {
      query: "",
      marks: [],
      activeIdx: -1,
    };

    const postFindResult = () => {
      if (!win.parent || typeof win.parent.postMessage !== "function") return;
      try {
        win.parent.postMessage(
          {
            type: FIND_RESULT_MESSAGE_TYPE,
            query: findState.query,
            total: findState.marks.length,
            activeIndex: findState.marks.length > 0 && findState.activeIdx >= 0 ? findState.activeIdx + 1 : 0,
          },
          extOrigin
        );
      } catch {
        // ignora
      }
    };

    const handleFindCommand = (data) => {
      const action = data && typeof data.action === "string" ? data.action : "search";
      const nextQuery = data && typeof data.query === "string" ? data.query.trim() : "";

      if (action === "clear" || !nextQuery) {
        clearFindHighlights(win.document);
        findState.query = "";
        findState.marks = [];
        findState.activeIdx = -1;
        postFindResult();
        return;
      }

      if (
        (action === "next" || action === "prev") &&
        nextQuery === findState.query &&
        findState.marks.length > 0 &&
        findState.marks[0].isConnected
      ) {
        const delta = action === "prev" ? -1 : 1;
        findState.activeIdx = focusFindMark(findState.marks, findState.activeIdx + delta);
        postFindResult();
        return;
      }

      const res = highlightFindMatches(win.document, nextQuery, win);
      findState.query = res.query;
      findState.marks = res.marks;
      findState.activeIdx = res.activeIndex > 0 ? res.activeIndex - 1 : -1;
      postFindResult();
    };

    const postStepFontScale = (payload) => {
      if (!win.parent || typeof win.parent.postMessage !== "function") return;
      try {
        win.parent.postMessage({ type: STEP_FONT_SCALE_MESSAGE_TYPE, ...payload }, extOrigin);
      } catch {
        // ignora
      }
    };

    // Intercepta Ctrl+F / Cmd+F e Ctrl + (+/- / 0) dentro do iframe
    win.document.addEventListener("keydown", (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = String(event.key || "").toLowerCase();
      if (key === "f") {
        event.preventDefault();
        if (win.parent && typeof win.parent.postMessage === "function") {
          try {
            win.parent.postMessage({ type: OPEN_FIND_MESSAGE_TYPE }, extOrigin);
          } catch {
            // ignora
          }
        }
        return;
      }
      if (key === "+" || key === "=") {
        event.preventDefault();
        postStepFontScale({ delta: 1 });
        return;
      }
      if (key === "-") {
        event.preventDefault();
        postStepFontScale({ delta: -1 });
        return;
      }
      if (key === "0") {
        event.preventDefault();
        postStepFontScale({ reset: true });
      }
    });

    // Intercepta Ctrl + rolagem do mouse dentro do iframe para ampliar/reduzir o tamanho do texto
    let lastWheelZoomAt = 0;
    if (typeof win.addEventListener === "function") {
      win.addEventListener(
        "wheel",
        (event) => {
          if (!event.ctrlKey || event.altKey || !event.deltaY) return;
          event.preventDefault();
          const now = Date.now();
          if (now - lastWheelZoomAt < WHEEL_ZOOM_THROTTLE_MS) return;
          lastWheelZoomAt = now;
          postStepFontScale({ delta: event.deltaY < 0 ? 1 : -1 });
        },
        { passive: false }
      );
    }

    // Atualiza preferências, localização de texto e extração para voz nativa enviados pelo painel lateral
    if (typeof win.addEventListener === "function") {
      win.addEventListener("message", (event) => {
        if (event.origin !== extOrigin) return;
        const data = event.data;
        if (!data || typeof data !== "object") return;

        if (data.type === APPLY_PREFS_MESSAGE_TYPE) {
          applyReaderPreferences(win.document, data);
          return;
        }

        if (data.type === FIND_MESSAGE_TYPE) {
          handleFindCommand(data);
          return;
        }

        if (data.type === JUMP_TO_NODE_MESSAGE_TYPE) {
          const jumpRes = jumpToOutlineNode(win.document, {
            nodeId: data.nodeId || "",
            artQuery: data.artQuery || "",
          });
          if (win.parent && typeof win.parent.postMessage === "function") {
            try {
              win.parent.postMessage(
                {
                  type: JUMP_RESULT_MESSAGE_TYPE,
                  found: jumpRes.found,
                  label: jumpRes.label,
                  nodeId: jumpRes.nodeId,
                  artQuery: data.artQuery || "",
                },
                extOrigin
              );
            } catch {
              // ignora
            }
          }
          return;
        }

        if (data.type === GET_READABLE_TEXT_MESSAGE_TYPE) {
          const payload = extractReadableSpeechPayload(win.document, win);
          if (win.parent && typeof win.parent.postMessage === "function") {
            try {
              win.parent.postMessage(
                {
                  type: READABLE_TEXT_MESSAGE_TYPE,
                  requestId: data.requestId || "",
                  source: payload.source,
                  text: payload.text,
                },
                extOrigin
              );
            } catch {
              // ignora
            }
          }
        }
      });
    }

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "local" && changes && changes[PREFS_STORAGE_KEY]?.newValue) {
          applyReaderPreferences(win.document, changes[PREFS_STORAGE_KEY].newValue);
        }
      });
    }

    return true;
  }

  const api = {
    READER_CLASS,
    HOME_CLASS,
    DARK_CLASS,
    SEPIA_CLASS,
    HC_CLASS,
    SPACING_CLASS,
    GUIDE_CLASS,
    HISTORY_ON_CLASS,
    HIST_REVOKED_CLASS,
    HIST_ALTERED_CLASS,
    HIST_INCLUDED_CLASS,
    HIST_VIDE_CLASS,
    JUMP_FLASH_CLASS,
    ART_CITE_BTN_CLASS,
    DEVICE_BAR_ID,
    GUIDE_ELEMENT_ID,
    EMPTY_BLOCK_CLASS,
    FIND_MARK_CLASS,
    FIND_CURRENT_CLASS,
    PREFS_STORAGE_KEY,
    READER_MESSAGE_TYPE,
    OPEN_EXTERNAL_MESSAGE_TYPE,
    APPLY_PREFS_MESSAGE_TYPE,
    STEP_FONT_SCALE_MESSAGE_TYPE,
    FIND_MESSAGE_TYPE,
    FIND_RESULT_MESSAGE_TYPE,
    OPEN_FIND_MESSAGE_TYPE,
    GET_READABLE_TEXT_MESSAGE_TYPE,
    READABLE_TEXT_MESSAGE_TYPE,
    NORM_ANALYSIS_MESSAGE_TYPE,
    JUMP_TO_NODE_MESSAGE_TYPE,
    JUMP_RESULT_MESSAGE_TYPE,
    CITE_DEVICE_MESSAGE_TYPE,
    isHtmlDocument,
    isInsideExtensionSidePanelFrame,
    isLegislacaoHomeUrl,
    isSameSidePanelNavigationUrl,
    collapseEmptyNormBlocks,
    extractReadablePageTitle,
    extractNormMetadata,
    extractReadableSpeechPayload,
    extractNormOutline,
    extractDeviceContextForElement,
    extractNormConnections,
    annotateNormHistory,
    analyzeNormDocument,
    jumpToOutlineNode,
    isBlockStruckThrough,
    normalizeSearchStringWithMap,
    clearFindHighlights,
    highlightFindMatches,
    focusFindMark,
    rewriteInternalNormLinks,
    applyReaderPreferences,
    handleDocumentLinkClick,
    activateSidePanelReader,
  };

  if (globalScope && globalScope.__TRE_CE_TEST_MODE__) {
    globalScope.__TRE_CE_SIDEPANEL_READER__ = api;
  }

  if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.getURL === "function") {
    activateSidePanelReader(globalScope, chrome.runtime.getURL(""));
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
