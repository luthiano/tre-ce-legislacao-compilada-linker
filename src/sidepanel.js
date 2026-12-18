/**
 * Controlador do painel lateral (Side Panel MV3) para leitura e navegação
 * restrita à Legislação Compilada do TRE-CE (https://www.tre-ce.jus.br/legislacao/compilada/).
 * Renderização segura via DOM APIs (sem strings HTML dinâmicas).
 */

import { CACHE_STORAGE_KEY, readCache } from "./cache.js";
import { copyNormLink } from "./clipboard.js";
import {
  isFavoritesStorageChange,
  isNormFavorite,
  readFavorites,
  toggleFavorite,
} from "./favorites.js";
import { insertLinkIntoActiveTab } from "./inserter.js";
import {
  buildSurgicalCitation,
  enrichNormConnections,
  findArticleMatch,
  normalizeArticleLookupKey,
} from "./sidepanel-intelligence.js";
import {
  DEFAULT_FONT_SCALE,
  DEFAULT_SIDEPANEL_PREFS,
  FONT_SCALE_STEP,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  SIDEPANEL_PREFS_KEY,
  clampFontScale,
  normalizeSidePanelPrefs,
  normalizeSpeechRate,
  normalizeTheme,
  readSidePanelPrefs,
  writeSidePanelPrefs,
} from "./sidepanel-prefs.js";
import {
  pickPreferredPortugueseVoice,
  splitTextIntoSpeechChunks,
} from "./sidepanel-speech.js";
import {
  LEGISLACAO_COMPILADA_HOME_URL,
  buildAdmEditUrl,
  buildNormFromPageInfo,
  isAllowedLegislacaoUrl,
  isIndividualNormUrl,
  normalizeNumeroAbbreviation,
  normalizeText,
  sanitizeExternalUrl,
  sanitizeText,
} from "./utils.js";

const els = {
  btnBack: document.getElementById("btn-back"),
  btnForward: document.getElementById("btn-forward"),
  btnHome: document.getElementById("btn-home"),
  btnNormsBase: document.getElementById("btn-norms-base"),
  btnReload: document.getElementById("btn-reload"),
  btnFind: document.getElementById("btn-find"),
  btnToggleFavorite: document.getElementById("btn-toggle-favorite"),
  toggleFavGlyph: document.getElementById("toggle-fav-glyph"),
  btnFavorites: document.getElementById("btn-favorites"),
  favCount: document.getElementById("fav-count"),
  btnOpenTab: document.getElementById("btn-open-tab"),
  btnFontDec: document.getElementById("btn-font-dec"),
  btnFontReset: document.getElementById("btn-font-reset"),
  btnFontInc: document.getElementById("btn-font-inc"),
  btnThemeToggle: document.getElementById("btn-theme-toggle"),
  themeIcon: document.getElementById("theme-icon"),
  themeLabel: document.getElementById("theme-label"),
  btnA11yInfo: document.getElementById("btn-a11y-info"),
  normToolsBar: document.getElementById("norm-tools-bar"),
  jumpArtForm: document.getElementById("jump-art-form"),
  jumpArtInput: document.getElementById("jump-art-input"),
  btnOutline: document.getElementById("btn-outline"),
  outlineCount: document.getElementById("outline-count"),
  btnXray: document.getElementById("btn-xray"),
  xrayCount: document.getElementById("xray-count"),
  btnHistoryToggle: document.getElementById("btn-history-toggle"),
  historyCount: document.getElementById("history-count"),
  outlineDrawer: document.getElementById("outline-drawer"),
  btnCloseOutline: document.getElementById("btn-close-outline"),
  outlineFilter: document.getElementById("outline-filter"),
  outlineTabBtns: Array.from(document.querySelectorAll("[data-outline-tab]")),
  outlineHeadingsBadge: document.getElementById("outline-headings-badge"),
  outlineArticlesBadge: document.getElementById("outline-articles-badge"),
  outlineEmpty: document.getElementById("outline-empty"),
  outlineList: document.getElementById("outline-list"),
  xrayDrawer: document.getElementById("xray-drawer"),
  btnCloseXray: document.getElementById("btn-close-xray"),
  btnXrayHistory: document.getElementById("btn-xray-history"),
  histCntRevoked: document.getElementById("hist-cnt-revoked"),
  histCntAltered: document.getElementById("hist-cnt-altered"),
  histCntIncluded: document.getElementById("hist-cnt-included"),
  histCntVide: document.getElementById("hist-cnt-vide"),
  xraySummary: document.getElementById("xray-summary"),
  xrayFilterBtns: Array.from(document.querySelectorAll("[data-xray-filter]")),
  xrayEmpty: document.getElementById("xray-empty"),
  xrayList: document.getElementById("xray-list"),
  findBar: document.getElementById("find-bar"),
  findInput: document.getElementById("find-input"),
  findCount: document.getElementById("find-count"),
  btnFindPrev: document.getElementById("btn-find-prev"),
  btnFindNext: document.getElementById("btn-find-next"),
  btnFindClose: document.getElementById("btn-find-close"),
  a11yDrawer: document.getElementById("a11y-drawer"),
  btnCloseA11y: document.getElementById("btn-close-a11y"),
  ttsStatus: document.getElementById("tts-status"),
  btnTtsPlay: document.getElementById("btn-tts-play"),
  btnTtsStop: document.getElementById("btn-tts-stop"),
  ttsRate: document.getElementById("tts-rate"),
  themeChoiceBtns: Array.from(document.querySelectorAll("[data-theme-choice]")),
  btnToggleSpacing: document.getElementById("btn-toggle-spacing"),
  spacingState: document.getElementById("spacing-state"),
  btnToggleGuide: document.getElementById("btn-toggle-guide"),
  guideState: document.getElementById("guide-state"),
  btnA11yReset: document.getElementById("btn-a11y-reset"),
  favoritesDrawer: document.getElementById("favorites-drawer"),
  btnCloseDrawer: document.getElementById("btn-close-drawer"),
  favoritesEmpty: document.getElementById("favorites-empty"),
  favoritesList: document.getElementById("favorites-list"),
  loadingBar: document.getElementById("loading-bar"),
  frame: document.getElementById("legislacao-frame"),
  toast: document.getElementById("panel-toast"),
  footerLink: document.getElementById("panel-footer-link"),
};

const DEFAULT_PANEL_TITLE = "Legislação Compilada do TRE-CE";
const PROJECT_GITHUB_URL = "https://github.com/luthiano/tre-ce-legislacao-compilada-linker";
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
const ALLOWED_READER_ORIGINS = new Set(["https://www.tre-ce.jus.br", "https://tre-ce.jus.br"]);

function createEmptyNormAnalysis() {
  return {
    isNormPage: false,
    headings: [],
    articles: [],
    rawConnections: [],
    connections: [],
    historyCounts: { revoked: 0, altered: 0, included: 0, vide: 0, total: 0 },
  };
}

const navState = {
  history: [],
  index: -1,
  currentUrl: LEGISLACAO_COMPILADA_HOME_URL,
  currentTitle: DEFAULT_PANEL_TITLE,
  currentPageMeta: null,
  currentNorm: null,
  favorites: [],
  cachedNorms: [],
  drawerOpen: false,
  a11yDrawerOpen: false,
  outlineDrawerOpen: false,
  xrayDrawerOpen: false,
  outlineTab: "structure",
  outlineFilterQuery: "",
  xrayFilter: "all",
  normAnalysis: createEmptyNormAnalysis(),
  findOpen: false,
  findQuery: "",
  findTotal: 0,
  findActive: 0,
  panelWindowId: null,
  prefs: { ...DEFAULT_SIDEPANEL_PREFS },
};

const speechState = {
  supported: typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function",
  status: "idle", // idle | loading | speaking | paused
  source: "page", // page | selection
  chunks: [],
  chunkIndex: 0,
  runToken: 0,
  pendingRequestId: "",
  pendingTimeout: null,
  voices: [],
};

let toastTimer = null;
let findDebounceTimer = null;
let lastWheelZoomAt = 0;

function showToast(message, variant = "default") {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.remove("is-success");
  if (variant === "success") els.toast.classList.add("is-success");
  els.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2400);
}

function openExternalTab(rawUrl) {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) return false;
  if (typeof chrome !== "undefined" && chrome.tabs?.create) {
    chrome.tabs.create({ url: safeUrl, active: true });
    return true;
  }
  window.open(safeUrl, "_blank", "noopener,noreferrer");
  return true;
}

async function resolvePanelWindowId() {
  if (typeof chrome === "undefined" || !chrome.windows) return null;
  try {
    const current = await chrome.windows.getCurrent?.();
    if (typeof current?.id === "number") return current.id;
  } catch {
    // fallback abaixo
  }
  try {
    const last = await chrome.windows.getLastFocused?.({ windowTypes: ["normal"] });
    if (typeof last?.id === "number") return last.id;
  } catch {
    // ignora
  }
  return null;
}

async function openNormsSearchPopup() {
  if (typeof chrome !== "undefined" && typeof chrome.action?.openPopup === "function") {
    const opts =
      typeof navState.panelWindowId === "number" ? { windowId: navState.panelWindowId } : undefined;
    try {
      if (opts) {
        await chrome.action.openPopup(opts);
      } else {
        await chrome.action.openPopup();
      }
      return true;
    } catch {
      if (opts) {
        try {
          await chrome.action.openPopup();
          return true;
        } catch {
          // segue para fallback via service worker
        }
      }
    }
  }

  const resp = await sendRuntimeMessage({
    type: "OPEN_SEARCH_WINDOW_FROM_SIDEPANEL",
    windowId: navState.panelWindowId,
  });
  if (resp?.ok) {
    return true;
  }

  showToast("Use Alt + Shift + L ou clique no ícone da extensão para abrir a Base de normas.");
  return false;
}

function updateNavButtons() {
  if (els.btnBack) els.btnBack.disabled = navState.index <= 0;
  if (els.btnForward) els.btnForward.disabled = navState.index >= navState.history.length - 1;
}

function resolveCurrentNorm() {
  const meta = navState.currentPageMeta || {
    url: navState.currentUrl,
    isNormPage: isIndividualNormUrl(navState.currentUrl),
    pageTitle: navState.currentTitle,
    normTitle: navState.currentTitle,
    ementa: "",
  };
  return buildNormFromPageInfo(meta, navState.cachedNorms);
}

function updateFavoriteToggleButton() {
  if (!els.btnToggleFavorite || !els.toggleFavGlyph) return;
  navState.currentNorm = resolveCurrentNorm();

  if (!navState.currentNorm) {
    els.btnToggleFavorite.disabled = true;
    els.btnToggleFavorite.classList.remove("is-favorite");
    els.btnToggleFavorite.setAttribute("aria-pressed", "false");
    els.btnToggleFavorite.title = "Abra uma norma específica para favoritar";
    els.btnToggleFavorite.setAttribute("aria-label", "Abra uma norma específica para favoritar");
    els.toggleFavGlyph.textContent = "☆";
    return;
  }

  const fav = isNormFavorite(navState.favorites, navState.currentNorm);
  els.btnToggleFavorite.disabled = false;
  els.btnToggleFavorite.classList.toggle("is-favorite", fav);
  els.btnToggleFavorite.setAttribute("aria-pressed", String(fav));
  els.toggleFavGlyph.textContent = fav ? "★" : "☆";
  const label = fav
    ? `Remover ${navState.currentNorm.rotulo} das favoritas`
    : `Adicionar ${navState.currentNorm.rotulo} às favoritas`;
  els.btnToggleFavorite.title = label;
  els.btnToggleFavorite.setAttribute("aria-label", label);
}

function getFrameTargetOrigin() {
  try {
    const parsed = new URL(navState.currentUrl);
    if (ALLOWED_READER_ORIGINS.has(parsed.origin)) return parsed.origin;
  } catch {
    // usa origem padrão abaixo
  }
  return "https://www.tre-ce.jus.br";
}

function postMessageToFrame(payload) {
  if (!els.frame || !els.frame.contentWindow) return false;
  try {
    els.frame.contentWindow.postMessage(payload, getFrameTargetOrigin());
    return true;
  } catch {
    return false;
  }
}

function postPrefsToFrame(prefs = navState.prefs) {
  postMessageToFrame({
    type: APPLY_PREFS_MESSAGE_TYPE,
    fontScale: prefs.fontScale,
    theme: prefs.theme,
    comfortableSpacing: prefs.comfortableSpacing,
    readingGuide: prefs.readingGuide,
    highlightHistory: Boolean(prefs.highlightHistory),
  });
}

function updateFindUi(total = navState.findTotal, active = navState.findActive) {
  navState.findTotal = Number.isFinite(total) ? Math.max(0, total) : 0;
  navState.findActive = Number.isFinite(active) ? Math.max(0, active) : 0;
  const hasQuery = navState.findQuery.trim().length > 0;

  if (els.findCount) {
    els.findCount.classList.toggle("is-empty", hasQuery && navState.findTotal === 0);
    els.findCount.textContent = hasQuery ? `${navState.findActive}/${navState.findTotal}` : "";
  }
  const canStep = hasQuery && navState.findTotal > 0;
  if (els.btnFindPrev) els.btnFindPrev.disabled = !canStep;
  if (els.btnFindNext) els.btnFindNext.disabled = !canStep;
}

function sendFindCommand(action, query = navState.findQuery) {
  const cleanQuery = typeof query === "string" ? query.trim() : "";
  navState.findQuery = cleanQuery;
  if (action === "clear" || !cleanQuery) {
    updateFindUi(0, 0);
  }
  postMessageToFrame({
    type: FIND_MESSAGE_TYPE,
    action,
    query: cleanQuery,
  });
}

function setFindBarOpen(open, { focusInput = true } = {}) {
  navState.findOpen = Boolean(open);
  if (els.findBar) els.findBar.hidden = !navState.findOpen;
  if (els.btnFind) {
    els.btnFind.classList.toggle("is-open", navState.findOpen);
    els.btnFind.setAttribute("aria-expanded", String(navState.findOpen));
  }
  if (navState.findOpen) {
    if (focusInput && els.findInput) {
      els.findInput.focus();
      els.findInput.select();
    }
    if (navState.findQuery.trim()) {
      sendFindCommand("search", navState.findQuery);
    }
  } else {
    if (findDebounceTimer) clearTimeout(findDebounceTimer);
    sendFindCommand("clear", "");
  }
}

/* ==================== Voz nativa (Web Speech API) ==================== */

function refreshSpeechVoices() {
  if (!speechState.supported) return [];
  try {
    speechState.voices = window.speechSynthesis.getVoices() || [];
  } catch {
    speechState.voices = [];
  }
  return speechState.voices;
}

function updateA11yIndicator() {
  if (!els.btnA11yInfo) return;
  const hasCustom =
    speechState.status === "speaking" ||
    speechState.status === "paused" ||
    navState.prefs.comfortableSpacing ||
    navState.prefs.readingGuide ||
    navState.prefs.theme === "sepia" ||
    navState.prefs.theme === "high-contrast";
  els.btnA11yInfo.classList.toggle("has-active", Boolean(hasCustom));
}

function updateSpeechUi(customStatusText = "") {
  if (!speechState.supported) {
    if (els.btnTtsPlay) {
      els.btnTtsPlay.disabled = true;
      els.btnTtsPlay.textContent = "▶ Ouvir";
      els.btnTtsPlay.setAttribute("aria-pressed", "false");
    }
    if (els.btnTtsStop) els.btnTtsStop.disabled = true;
    if (els.ttsRate) els.ttsRate.disabled = true;
    if (els.ttsStatus) {
      els.ttsStatus.textContent = "Leitura em voz alta nativa indisponível neste navegador.";
    }
    updateA11yIndicator();
    return;
  }

  const isSpeaking = speechState.status === "speaking";
  const isPaused = speechState.status === "paused";
  const isLoading = speechState.status === "loading";

  if (els.btnTtsPlay) {
    els.btnTtsPlay.disabled = isLoading;
    els.btnTtsPlay.classList.toggle("is-active", isSpeaking || isPaused);
    els.btnTtsPlay.setAttribute("aria-pressed", String(isSpeaking));
    els.btnTtsPlay.textContent = isLoading
      ? "Carregando..."
      : isSpeaking
        ? "⏸ Pausar"
        : isPaused
          ? "▶ Continuar"
          : "▶ Ouvir";
  }

  if (els.btnTtsStop) {
    els.btnTtsStop.disabled = speechState.status === "idle";
  }

  if (els.ttsStatus) {
    if (customStatusText) {
      els.ttsStatus.textContent = customStatusText;
    } else if (isLoading) {
      els.ttsStatus.textContent = "Preparando texto da norma para leitura...";
    } else if (isSpeaking) {
      const total = Math.max(1, speechState.chunks.length);
      const current = Math.min(total, speechState.chunkIndex + 1);
      const originLabel = speechState.source === "selection" ? "trecho selecionado" : "norma";
      els.ttsStatus.textContent = `Lendo ${originLabel} (${current}/${total}) · ${navState.prefs.speechRate}x`;
    } else if (isPaused) {
      const total = Math.max(1, speechState.chunks.length);
      const current = Math.min(total, speechState.chunkIndex + 1);
      els.ttsStatus.textContent = `Leitura pausada (${current}/${total}). Clique em Continuar para retomar.`;
    } else {
      els.ttsStatus.textContent =
        "Lê o trecho selecionado ou o inteiro teor da norma usando a voz em português do navegador.";
    }
  }

  updateA11yIndicator();
}

function stopSpeech({ silent = false } = {}) {
  speechState.runToken += 1;
  if (speechState.pendingTimeout) {
    clearTimeout(speechState.pendingTimeout);
    speechState.pendingTimeout = null;
  }
  speechState.pendingRequestId = "";
  speechState.chunks = [];
  speechState.chunkIndex = 0;
  speechState.status = "idle";

  if (speechState.supported) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignora
    }
  }

  if (!silent) {
    updateSpeechUi();
  }
}

function speakChunkAt(index, token) {
  if (!speechState.supported) return;
  if (token !== speechState.runToken || speechState.status !== "speaking") return;

  if (index >= speechState.chunks.length) {
    stopSpeech();
    updateSpeechUi("Leitura concluída.");
    return;
  }

  speechState.chunkIndex = index;
  updateSpeechUi();

  const utterance = new SpeechSynthesisUtterance(speechState.chunks[index]);
  const voices = speechState.voices.length > 0 ? speechState.voices : refreshSpeechVoices();
  const preferredVoice = pickPreferredPortugueseVoice(voices);
  if (preferredVoice) {
    utterance.voice = preferredVoice;
    utterance.lang = preferredVoice.lang || "pt-BR";
  } else {
    utterance.lang = "pt-BR";
  }
  utterance.rate = normalizeSpeechRate(navState.prefs.speechRate);

  utterance.onend = () => {
    if (token !== speechState.runToken || speechState.status !== "speaking") return;
    speakChunkAt(index + 1, token);
  };

  utterance.onerror = (evt) => {
    if (token !== speechState.runToken || speechState.status !== "speaking") return;
    if (evt && (evt.error === "canceled" || evt.error === "interrupted")) return;
    stopSpeech();
    updateSpeechUi("Não foi possível reproduzir o áudio neste navegador.");
    showToast("Voz nativa indisponível ou bloqueada neste navegador.");
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    stopSpeech();
    updateSpeechUi("Falha ao iniciar a síntese de voz do navegador.");
  }
}

function startSpeechWithText(rawText, source = "page") {
  if (!speechState.supported) {
    updateSpeechUi();
    return;
  }
  const chunks = splitTextIntoSpeechChunks(rawText);
  if (chunks.length === 0) {
    stopSpeech();
    updateSpeechUi("Nenhum texto legível encontrado nesta página.");
    showToast("Nenhum texto encontrado para leitura.");
    return;
  }

  speechState.runToken += 1;
  const token = speechState.runToken;
  speechState.source = source === "selection" ? "selection" : "page";
  speechState.chunks = chunks;
  speechState.chunkIndex = 0;
  speechState.status = "speaking";

  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignora
  }

  speakChunkAt(0, token);
}

function pauseSpeech() {
  if (speechState.status !== "speaking") return;
  speechState.runToken += 1;
  speechState.status = "paused";
  if (speechState.supported) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignora
    }
  }
  updateSpeechUi();
}

function resumeSpeech() {
  if (speechState.status !== "paused" || speechState.chunks.length === 0) return;
  speechState.runToken += 1;
  const token = speechState.runToken;
  speechState.status = "speaking";
  speakChunkAt(speechState.chunkIndex, token);
}

function requestAndStartSpeech() {
  if (!speechState.supported) {
    updateSpeechUi();
    return;
  }
  if (speechState.pendingTimeout) {
    clearTimeout(speechState.pendingTimeout);
    speechState.pendingTimeout = null;
  }
  const requestId = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  speechState.pendingRequestId = requestId;
  speechState.status = "loading";
  updateSpeechUi();

  const sent = postMessageToFrame({
    type: GET_READABLE_TEXT_MESSAGE_TYPE,
    requestId,
  });

  if (!sent) {
    stopSpeech();
    updateSpeechUi("Aguarde o carregamento da página para iniciar a leitura.");
    return;
  }

  speechState.pendingTimeout = setTimeout(() => {
    if (speechState.pendingRequestId !== requestId) return;
    stopSpeech();
    updateSpeechUi("Aguarde o carregamento completo da página e tente novamente.");
  }, 2500);
}

function handleToggleSpeechPlay() {
  if (!speechState.supported) return;
  if (speechState.status === "speaking") {
    pauseSpeech();
    return;
  }
  if (speechState.status === "paused") {
    resumeSpeech();
    return;
  }
  if (speechState.status === "idle") {
    requestAndStartSpeech();
  }
}

/* ==================== Acessibilidade visual e gavetas ==================== */

function closeAllDrawersExcept(keep = "") {
  if (keep !== "favorites" && navState.drawerOpen) setDrawerOpen(false);
  if (keep !== "a11y" && navState.a11yDrawerOpen) setA11yDrawerOpen(false);
  if (keep !== "outline" && navState.outlineDrawerOpen) setOutlineDrawerOpen(false);
  if (keep !== "xray" && navState.xrayDrawerOpen) setXrayDrawerOpen(false);
}

function setA11yDrawerOpen(open) {
  navState.a11yDrawerOpen = Boolean(open);
  if (navState.a11yDrawerOpen) {
    closeAllDrawersExcept("a11y");
  }
  if (els.a11yDrawer) els.a11yDrawer.hidden = !navState.a11yDrawerOpen;
  if (els.btnA11yInfo) {
    els.btnA11yInfo.classList.toggle("is-open", navState.a11yDrawerOpen);
    els.btnA11yInfo.setAttribute("aria-expanded", String(navState.a11yDrawerOpen));
  }
}

function setOutlineDrawerOpen(open) {
  navState.outlineDrawerOpen = Boolean(open);
  if (navState.outlineDrawerOpen) {
    closeAllDrawersExcept("outline");
    renderOutlineDrawer();
  }
  if (els.outlineDrawer) els.outlineDrawer.hidden = !navState.outlineDrawerOpen;
  if (els.btnOutline) {
    els.btnOutline.classList.toggle("is-open", navState.outlineDrawerOpen);
    els.btnOutline.setAttribute("aria-expanded", String(navState.outlineDrawerOpen));
  }
  if (navState.outlineDrawerOpen && els.outlineFilter) {
    els.outlineFilter.focus();
  }
}

function setXrayDrawerOpen(open) {
  navState.xrayDrawerOpen = Boolean(open);
  if (navState.xrayDrawerOpen) {
    closeAllDrawersExcept("xray");
    renderXrayDrawer();
  }
  if (els.xrayDrawer) els.xrayDrawer.hidden = !navState.xrayDrawerOpen;
  if (els.btnXray) {
    els.btnXray.classList.toggle("is-open", navState.xrayDrawerOpen);
    els.btnXray.setAttribute("aria-expanded", String(navState.xrayDrawerOpen));
  }
}

function applyPanelAccessibilityUi(prefs) {
  const normalized = normalizeSidePanelPrefs(prefs);
  navState.prefs = normalized;

  document.documentElement.dataset.theme = normalized.theme;

  if (els.btnFontDec) els.btnFontDec.disabled = normalized.fontScale <= MIN_FONT_SCALE;
  if (els.btnFontInc) els.btnFontInc.disabled = normalized.fontScale >= MAX_FONT_SCALE;
  if (els.btnFontReset) {
    els.btnFontReset.textContent = `${normalized.fontScale}%`;
    els.btnFontReset.title =
      normalized.fontScale === DEFAULT_FONT_SCALE
        ? "Tamanho padrão do texto (100%)"
        : "Clique para restaurar o tamanho padrão (100%)";
  }

  const isDarkLike = normalized.theme === "dark" || normalized.theme === "high-contrast";
  if (els.btnThemeToggle) {
    els.btnThemeToggle.setAttribute("aria-pressed", String(isDarkLike));
    els.btnThemeToggle.title = isDarkLike ? "Alternar para modo claro" : "Alternar para modo escuro";
    els.btnThemeToggle.setAttribute(
      "aria-label",
      isDarkLike ? "Alternar para modo claro" : "Alternar para modo escuro"
    );
  }
  if (els.themeIcon) {
    els.themeIcon.textContent =
      normalized.theme === "high-contrast"
        ? "◐"
        : normalized.theme === "sepia"
          ? "📄"
          : isDarkLike
            ? "☀️"
            : "🌙";
  }
  if (els.themeLabel) {
    els.themeLabel.textContent =
      normalized.theme === "high-contrast"
        ? "Contraste"
        : normalized.theme === "sepia"
          ? "Sépia"
          : isDarkLike
            ? "Claro"
            : "Escuro";
  }

  for (const btn of els.themeChoiceBtns) {
    const choice = normalizeTheme(btn.dataset.themeChoice);
    btn.setAttribute("aria-pressed", String(choice === normalized.theme));
  }

  if (els.btnToggleSpacing) {
    els.btnToggleSpacing.setAttribute("aria-pressed", String(normalized.comfortableSpacing));
  }
  if (els.spacingState) {
    els.spacingState.textContent = normalized.comfortableSpacing ? "Ativo" : "Desligado";
  }

  if (els.btnToggleGuide) {
    els.btnToggleGuide.setAttribute("aria-pressed", String(normalized.readingGuide));
  }
  if (els.guideState) {
    els.guideState.textContent = normalized.readingGuide ? "Ativo" : "Desligado";
  }

  if (els.ttsRate) {
    els.ttsRate.value = String(normalized.speechRate);
  }

  if (els.btnHistoryToggle) {
    els.btnHistoryToggle.setAttribute("aria-pressed", String(normalized.highlightHistory));
  }
  if (els.btnXrayHistory) {
    els.btnXrayHistory.setAttribute("aria-pressed", String(normalized.highlightHistory));
    els.btnXrayHistory.textContent = normalized.highlightHistory ? "Destaque ativo" : "Ativar destaque";
  }

  updateA11yIndicator();
  postPrefsToFrame(normalized);
}

async function updateAccessibilityPrefs(partial) {
  const prevRate = navState.prefs.speechRate;
  const next = normalizeSidePanelPrefs({ ...navState.prefs, ...partial });
  applyPanelAccessibilityUi(next);
  await writeSidePanelPrefs(next);

  if (next.speechRate !== prevRate && speechState.status === "speaking") {
    speechState.runToken += 1;
    const token = speechState.runToken;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignora
    }
    speakChunkAt(speechState.chunkIndex, token);
  }
}

function stepFontScale(delta) {
  const dir = delta > 0 ? 1 : delta < 0 ? -1 : 0;
  if (!dir) return;
  const target = clampFontScale(navState.prefs.fontScale + dir * FONT_SCALE_STEP);
  if (target !== navState.prefs.fontScale) {
    updateAccessibilityPrefs({ fontScale: target });
  }
}

function navigateTo(rawUrl, rawTitle = "", { pushHistory = true } = {}) {
  if (rawUrl && !isAllowedLegislacaoUrl(rawUrl)) {
    openExternalTab(rawUrl);
    showToast("Link externo aberto em nova aba.");
    return;
  }

  const safeUrl = isAllowedLegislacaoUrl(rawUrl) ? rawUrl : LEGISLACAO_COMPILADA_HOME_URL;
  const title = sanitizeText(rawTitle) || DEFAULT_PANEL_TITLE;

  if (speechState.status !== "idle") {
    stopSpeech();
  }

  if (pushHistory) {
    if (navState.history[navState.index]?.url !== safeUrl) {
      navState.history = navState.history.slice(0, navState.index + 1);
      navState.history.push({ url: safeUrl, title });
      navState.index = navState.history.length - 1;
    }
  }

  navState.currentUrl = safeUrl;
  navState.currentTitle = title;
  navState.currentPageMeta = {
    url: safeUrl,
    isNormPage: isIndividualNormUrl(safeUrl),
    pageTitle: title,
    normTitle: isIndividualNormUrl(safeUrl) ? title : "",
    ementa: "",
  };

  resetNormAnalysis(isIndividualNormUrl(safeUrl));
  updateFavoriteToggleButton();
  if (navState.findOpen) {
    updateFindUi(0, 0);
  }
  if (els.loadingBar) els.loadingBar.hidden = false;
  if (els.frame) {
    els.frame.src = safeUrl;
  }
  updateNavButtons();
}

function syncNavigationFromFrame(data) {
  const rawUrl = data?.url;
  if (!isAllowedLegislacaoUrl(rawUrl)) return;
  const cleanTitle = sanitizeText(data?.pageTitle) || DEFAULT_PANEL_TITLE;
  const currentEntry = navState.history[navState.index];
  const urlChanged = !currentEntry || currentEntry.url !== rawUrl;

  if (urlChanged) {
    if (speechState.status !== "idle") {
      stopSpeech();
    }
    resetNormAnalysis(Boolean(data?.isNormPage) || isIndividualNormUrl(rawUrl));
    navState.history = navState.history.slice(0, navState.index + 1);
    navState.history.push({ url: rawUrl, title: cleanTitle });
    navState.index = navState.history.length - 1;
  } else if (cleanTitle !== DEFAULT_PANEL_TITLE) {
    currentEntry.title = cleanTitle;
  }

  navState.currentUrl = rawUrl;
  navState.currentTitle = cleanTitle;
  navState.currentPageMeta = {
    url: rawUrl,
    isNormPage: Boolean(data?.isNormPage) || isIndividualNormUrl(rawUrl),
    pageTitle: cleanTitle,
    normTitle: sanitizeText(data?.normTitle || ""),
    ementa: sanitizeText(data?.ementa || ""),
  };

  if (els.normToolsBar) {
    els.normToolsBar.hidden = !navState.currentPageMeta.isNormPage;
  }
  updateFavoriteToggleButton();
  postPrefsToFrame(navState.prefs);
  if (navState.findOpen && navState.findQuery.trim()) {
    sendFindCommand("search", navState.findQuery);
  }
  if (els.loadingBar) els.loadingBar.hidden = true;
  updateNavButtons();
}

/* ==================== Sugestão 1 e 3: Índice Inteligente, Citação Cirúrgica e Raio-X ==================== */

function resetNormAnalysis(isNormPage = false) {
  navState.normAnalysis = createEmptyNormAnalysis();
  navState.normAnalysis.isNormPage = Boolean(isNormPage);
  navState.outlineFilterQuery = "";
  navState.xrayFilter = "all";
  if (els.jumpArtInput) els.jumpArtInput.value = "";
  if (els.outlineFilter) els.outlineFilter.value = "";
  if (navState.outlineDrawerOpen) setOutlineDrawerOpen(false);
  if (navState.xrayDrawerOpen) setXrayDrawerOpen(false);
  if (els.normToolsBar) els.normToolsBar.hidden = !isNormPage;
  updateNormToolsBadges();
}

function updateNormToolsBadges() {
  const { isNormPage, articles, connections, historyCounts } = navState.normAnalysis;
  if (els.normToolsBar) {
    els.normToolsBar.hidden = !isNormPage;
  }
  if (els.outlineCount) {
    els.outlineCount.textContent = String(articles.length);
  }
  if (els.xrayCount) {
    const normConnCount = connections.filter((c) => c.role !== "referencia").length;
    els.xrayCount.textContent = String(normConnCount || connections.length);
  }
  if (els.btnXray) {
    const hasRevoked = connections.some((c) => c.status === "revogada" || c.status === "sem-efeito");
    els.btnXray.classList.toggle("has-alert", hasRevoked);
  }
  if (els.historyCount) {
    const total = historyCounts?.total || 0;
    els.historyCount.textContent = String(total);
    els.historyCount.hidden = total === 0;
  }
  if (els.histCntRevoked) els.histCntRevoked.textContent = String(historyCounts?.revoked || 0);
  if (els.histCntAltered) els.histCntAltered.textContent = String(historyCounts?.altered || 0);
  if (els.histCntIncluded) els.histCntIncluded.textContent = String(historyCounts?.included || 0);
  if (els.histCntVide) els.histCntVide.textContent = String(historyCounts?.vide || 0);
}

function handleNormAnalysis(data) {
  const isNormPage = Boolean(data?.isNormPage);
  const headings = Array.isArray(data?.headings) ? data.headings : [];
  const articles = Array.isArray(data?.articles) ? data.articles : [];
  const rawConnections = Array.isArray(data?.connections) ? data.connections : [];
  const historyCounts = data?.historyCounts || { revoked: 0, altered: 0, included: 0, vide: 0, total: 0 };

  navState.normAnalysis = {
    isNormPage,
    headings,
    articles,
    rawConnections,
    connections: enrichNormConnections(rawConnections, navState.cachedNorms),
    historyCounts,
  };

  navState.outlineTab = headings.length > 0 ? "structure" : "articles";
  updateNormToolsBadges();

  if (navState.outlineDrawerOpen) {
    renderOutlineDrawer();
  }
  if (navState.xrayDrawerOpen) {
    renderXrayDrawer();
  }
}

function jumpToNodeOrArticle({ nodeId = "", artQuery = "" } = {}) {
  postMessageToFrame({
    type: JUMP_TO_NODE_MESSAGE_TYPE,
    nodeId,
    artQuery,
  });
}

async function handleCiteDevice(mode, device) {
  const currentNorm = navState.currentNorm || resolveCurrentNorm() || {
    rotulo: navState.currentTitle,
    url: navState.currentUrl,
  };
  const citation = buildSurgicalCitation(currentNorm, device);
  if (!citation) {
    showToast("Não foi possível montar a citação deste dispositivo.");
    return;
  }

  if (mode === "insert") {
    const insertRes = await insertLinkIntoActiveTab({
      rotulo: citation.rotulo,
      url: citation.url,
    });
    if (insertRes?.inserted) {
      showToast(`Inserido: ${citation.rotulo}`, "success");
      return;
    }
    const copyRes = await copyNormLink({ rotulo: citation.rotulo, url: citation.url });
    if (copyRes.ok) {
      const reason = insertRes?.blocked
        ? "Inserção bloqueada neste domínio · citação copiada!"
        : `Citação copiada (sem editor ativo): ${citation.rotulo}`;
      showToast(reason, "success");
    } else {
      showToast("Não foi possível inserir ou copiar a citação.");
    }
    return;
  }

  const copyRes = await copyNormLink({ rotulo: citation.rotulo, url: citation.url });
  if (copyRes.ok) {
    showToast(`Citação copiada: ${citation.rotulo}`, "success");
  } else {
    showToast("Não foi possível copiar a citação.");
  }
}

function renderOutlineDrawer() {
  if (!els.outlineList || !els.outlineEmpty) return;
  const { headings, articles } = navState.normAnalysis;

  if (els.outlineHeadingsBadge) els.outlineHeadingsBadge.textContent = String(headings.length);
  if (els.outlineArticlesBadge) els.outlineArticlesBadge.textContent = String(articles.length);

  for (const btn of els.outlineTabBtns) {
    btn.setAttribute("aria-selected", String(btn.dataset.outlineTab === navState.outlineTab));
  }

  const rawFilter = navState.outlineFilterQuery.trim();
  const normFilter = normalizeText(rawFilter);
  const artKeyQuery = normalizeArticleLookupKey(rawFilter);

  const fragment = document.createDocumentFragment();
  let rendered = 0;

  if (navState.outlineTab === "structure") {
    const filtered = normFilter
      ? headings.filter((h) => normalizeText(`${h.label} ${h.subtitle}`).includes(normFilter))
      : headings;

    for (const h of filtered) {
      const li = document.createElement("li");
      li.className = "drawer-item outline-heading-item";
      li.dataset.level = String(h.level || 3);

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "drawer-item-main";
      mainBtn.title = `Ir para ${h.label}${h.subtitle ? ` — ${h.subtitle}` : ""}`;

      const titleSpan = document.createElement("span");
      titleSpan.className = "drawer-item-title";
      titleSpan.textContent = h.label;
      mainBtn.appendChild(titleSpan);

      if (h.subtitle) {
        const subSpan = document.createElement("span");
        subSpan.className = "drawer-item-sub";
        subSpan.textContent = h.subtitle;
        mainBtn.appendChild(subSpan);
      }

      mainBtn.addEventListener("click", () => {
        jumpToNodeOrArticle({ nodeId: h.id });
        setOutlineDrawerOpen(false);
      });

      li.appendChild(mainBtn);
      fragment.appendChild(li);
      rendered += 1;
    }
  } else {
    const filtered = normFilter
      ? articles.filter((a) => {
          if (artKeyQuery && (a.artKey === artKeyQuery || a.artKey.startsWith(artKeyQuery))) return true;
          return normalizeText(`${a.artDisplay} ${a.preview}`).includes(normFilter);
        })
      : articles;

    for (const a of filtered) {
      const li = document.createElement("li");
      li.className = "drawer-item outline-article-item";
      if (a.revoked) li.classList.add("is-revoked");

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "drawer-item-main";
      mainBtn.title = `Saltar para ${a.artDisplay}`;

      const titleSpan = document.createElement("span");
      titleSpan.className = "drawer-item-title";
      titleSpan.textContent = a.revoked ? `${a.artDisplay} (Revogado)` : a.artDisplay;

      const subSpan = document.createElement("span");
      subSpan.className = "drawer-item-sub";
      subSpan.textContent = a.preview || a.artDisplay;

      mainBtn.append(titleSpan, subSpan);
      mainBtn.addEventListener("click", () => {
        jumpToNodeOrArticle({ nodeId: a.id });
        setOutlineDrawerOpen(false);
      });

      const actionsDiv = document.createElement("div");
      actionsDiv.className = "outline-item-actions";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "outline-action-btn";
      copyBtn.textContent = "Copiar";
      copyBtn.title = `Copiar citação com link direto para ${a.artDisplay}`;
      copyBtn.addEventListener("click", () => {
        handleCiteDevice("copy", {
          article: a.artKey,
          artKey: a.artKey,
          fragmentText: a.fragmentText,
        });
      });

      const insertBtn = document.createElement("button");
      insertBtn.type = "button";
      insertBtn.className = "outline-action-btn outline-action-insert";
      insertBtn.textContent = "Inserir";
      insertBtn.title = `Inserir citação de ${a.artDisplay} no editor ativo`;
      insertBtn.addEventListener("click", () => {
        handleCiteDevice("insert", {
          article: a.artKey,
          artKey: a.artKey,
          fragmentText: a.fragmentText,
        });
      });

      actionsDiv.append(copyBtn, insertBtn);
      li.append(mainBtn, actionsDiv);
      fragment.appendChild(li);
      rendered += 1;
    }
  }

  els.outlineEmpty.hidden = rendered > 0;
  if (rendered === 0) {
    els.outlineEmpty.textContent =
      navState.outlineTab === "structure" && headings.length === 0
        ? "Esta norma não possui divisões de Título/Capítulo. Use a aba Artigos."
        : "Nenhum item corresponde ao filtro informado.";
  }
  els.outlineList.replaceChildren(fragment);
}

const ROLE_LABELS = {
  alteradora: "Alteradora",
  vide: "Vide",
  citada: "Citada",
  referencia: "Referência",
};

function renderXrayDrawer() {
  if (!els.xrayList || !els.xrayEmpty) return;
  const allConns = navState.normAnalysis.connections || [];

  for (const btn of els.xrayFilterBtns) {
    btn.setAttribute("aria-selected", String(btn.dataset.xrayFilter === navState.xrayFilter));
  }

  const alterCount = allConns.filter((c) => c.role === "alteradora").length;
  const revokedCount = allConns.filter((c) => c.status === "revogada" || c.status === "sem-efeito").length;
  const normOnly = allConns.filter((c) => c.role !== "referencia");

  if (els.xraySummary) {
    const parts = [`${normOnly.length} ${normOnly.length === 1 ? "norma conectada" : "normas conectadas"}`];
    if (alterCount > 0) parts.push(`${alterCount} ${alterCount === 1 ? "alteradora" : "alteradoras"}`);
    if (revokedCount > 0) parts.push(`${revokedCount} revogada${revokedCount === 1 ? "" : "s"}`);
    if (navState.cachedNorms.length === 0 && normOnly.some((c) => c.isInternal)) {
      parts.push("sincronize o buscador para status Vigente/Revogada");
    }
    els.xraySummary.textContent = parts.join(" · ");
  }

  const filtered =
    navState.xrayFilter === "all"
      ? normOnly.length > 0
        ? normOnly
        : allConns
      : allConns.filter((c) => c.role === navState.xrayFilter);

  const fragment = document.createDocumentFragment();
  for (const conn of filtered) {
    const li = document.createElement("li");
    li.className = "drawer-item xray-item";

    const mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "drawer-item-main";
    mainBtn.title = conn.isInternal
      ? `Abrir ${conn.label} no painel lateral`
      : `Abrir ${conn.label} em nova aba`;

    const titleSpan = document.createElement("span");
    titleSpan.className = "drawer-item-title";
    titleSpan.textContent = conn.count > 1 ? `${conn.label} (${conn.count}×)` : conn.label;

    const metaDiv = document.createElement("div");
    metaDiv.className = "xray-item-meta";

    const statusBadge = document.createElement("span");
    statusBadge.className = `xray-badge status-${conn.status}`;
    statusBadge.textContent = conn.statusLabel;
    if (conn.statusDetail) statusBadge.title = conn.statusDetail;
    metaDiv.appendChild(statusBadge);

    const roleBadge = document.createElement("span");
    roleBadge.className = `xray-badge role-badge role-${conn.role}`;
    roleBadge.textContent = ROLE_LABELS[conn.role] || "Citada";
    metaDiv.appendChild(roleBadge);

    mainBtn.append(titleSpan, metaDiv);

    const detailText = conn.statusDetail || conn.ementa;
    if (detailText) {
      const subSpan = document.createElement("span");
      subSpan.className = "drawer-item-sub";
      subSpan.textContent = detailText;
      mainBtn.appendChild(subSpan);
    }

    mainBtn.addEventListener("click", () => {
      if (conn.isInternal) {
        navigateTo(conn.url, conn.label);
      } else {
        openExternalTab(conn.url);
        showToast("Norma externa aberta em nova aba.");
      }
      setXrayDrawerOpen(false);
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "drawer-item-btn";
    copyBtn.textContent = "Copiar";
    copyBtn.title = `Copiar link de ${conn.label}`;
    copyBtn.addEventListener("click", async () => {
      const res = await copyNormLink({
        rotulo: normalizeNumeroAbbreviation(conn.label),
        url: conn.url,
      });
      if (res.ok) {
        showToast("Link clicável copiado!", "success");
      } else {
        showToast("Não foi possível copiar o link.");
      }
    });

    li.append(mainBtn, copyBtn);
    fragment.appendChild(li);
  }

  els.xrayEmpty.hidden = filtered.length > 0;
  els.xrayList.replaceChildren(fragment);
}

function setDrawerOpen(open) {
  navState.drawerOpen = Boolean(open);
  if (navState.drawerOpen) {
    closeAllDrawersExcept("favorites");
  }
  if (els.favoritesDrawer) els.favoritesDrawer.hidden = !navState.drawerOpen;
  if (els.btnFavorites) {
    els.btnFavorites.classList.toggle("is-open", navState.drawerOpen);
    els.btnFavorites.setAttribute("aria-expanded", String(navState.drawerOpen));
  }
}

function renderFavoritesDrawer() {
  if (els.favCount) {
    els.favCount.textContent = String(navState.favorites.length);
  }
  if (!els.favoritesList || !els.favoritesEmpty) return;

  if (navState.favorites.length === 0) {
    els.favoritesEmpty.hidden = false;
    els.favoritesList.replaceChildren();
    return;
  }

  els.favoritesEmpty.hidden = true;
  const fragment = document.createDocumentFragment();

  for (const item of navState.favorites) {
    const li = document.createElement("li");
    li.className = "drawer-item";

    const isInternal = isAllowedLegislacaoUrl(item.url);
    const mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "drawer-item-main";
    mainBtn.title = isInternal
      ? `Abrir ${item.rotulo} no painel lateral`
      : `Abrir ${item.rotulo} em nova aba (documento externo à Legislação Compilada)`;

    const titleSpan = document.createElement("span");
    titleSpan.className = "drawer-item-title";
    titleSpan.textContent = item.rotulo;

    const subSpan = document.createElement("span");
    subSpan.className = "drawer-item-sub";
    subSpan.textContent = item.ementa || item.titulo || DEFAULT_PANEL_TITLE;

    mainBtn.appendChild(titleSpan);
    mainBtn.appendChild(subSpan);
    mainBtn.addEventListener("click", () => {
      if (isAllowedLegislacaoUrl(item.url)) {
        navigateTo(item.url, item.rotulo);
      } else {
        openExternalTab(item.url);
        showToast("Documento externo aberto em nova aba.");
      }
      setDrawerOpen(false);
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "drawer-item-btn";
    copyBtn.textContent = "Copiar";
    copyBtn.title = `Copiar link de ${item.rotulo}`;
    copyBtn.addEventListener("click", async () => {
      const res = await copyNormLink({
        ...item,
        rotulo: normalizeNumeroAbbreviation(item.rotulo),
      });
      if (res.ok) {
        showToast("Link clicável copiado!", "success");
      } else {
        showToast("Não foi possível copiar o link.");
      }
    });

    li.appendChild(mainBtn);
    li.appendChild(copyBtn);
    fragment.appendChild(li);
  }

  els.favoritesList.replaceChildren(fragment);
}

async function refreshFavorites() {
  const res = await readFavorites();
  navState.favorites = res.items || [];
  renderFavoritesDrawer();
  updateFavoriteToggleButton();
}

async function refreshCachedNorms() {
  const cacheEntry = await readCache();
  navState.cachedNorms = cacheEntry?.items || [];
  updateFavoriteToggleButton();
  if (navState.normAnalysis.rawConnections.length > 0) {
    navState.normAnalysis.connections = enrichNormConnections(
      navState.normAnalysis.rawConnections,
      navState.cachedNorms
    );
    updateNormToolsBadges();
    if (navState.xrayDrawerOpen) {
      renderXrayDrawer();
    }
  }
}

async function handleToggleCurrentFavorite() {
  const norm = navState.currentNorm || resolveCurrentNorm();
  if (!norm) return;

  const res = await toggleFavorite(navState.favorites, norm);
  navState.favorites = res.items;
  renderFavoritesDrawer();
  updateFavoriteToggleButton();

  if (res.added) {
    showToast(`★ ${norm.rotulo} adicionada às favoritas!`, "success");
  } else {
    showToast(`${norm.rotulo} removida das favoritas.`);
  }
}

function sendRuntimeMessage(payload) {
  return new Promise((resolve) => {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      resolve(null);
      return;
    }
    try {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response || null);
      });
    } catch {
      resolve(null);
    }
  });
}

function bindEvents() {
  if (els.frame) {
    els.frame.addEventListener("load", () => {
      if (els.loadingBar) els.loadingBar.hidden = true;
      postPrefsToFrame(navState.prefs);
    });
  }

  if (speechState.supported && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", refreshSpeechVoices);
  }

  window.addEventListener("pagehide", () => stopSpeech({ silent: true }));
  window.addEventListener("beforeunload", () => stopSpeech({ silent: true }));

  els.btnBack?.addEventListener("click", () => {
    if (navState.index > 0) {
      navState.index -= 1;
      const entry = navState.history[navState.index];
      navigateTo(entry.url, entry.title, { pushHistory: false });
    }
  });

  els.btnForward?.addEventListener("click", () => {
    if (navState.index < navState.history.length - 1) {
      navState.index += 1;
      const entry = navState.history[navState.index];
      navigateTo(entry.url, entry.title, { pushHistory: false });
    }
  });

  els.btnHome?.addEventListener("click", () => {
    navigateTo(LEGISLACAO_COMPILADA_HOME_URL, DEFAULT_PANEL_TITLE);
  });

  els.btnNormsBase?.addEventListener("click", () => {
    openNormsSearchPopup();
  });

  els.btnReload?.addEventListener("click", () => {
    navigateTo(navState.currentUrl, navState.currentTitle, { pushHistory: false });
  });

  els.btnFind?.addEventListener("click", () => {
    setFindBarOpen(!navState.findOpen);
  });

  els.btnFindClose?.addEventListener("click", () => {
    setFindBarOpen(false);
  });

  els.btnFindNext?.addEventListener("click", () => {
    sendFindCommand("next", els.findInput?.value || navState.findQuery);
  });

  els.btnFindPrev?.addEventListener("click", () => {
    sendFindCommand("prev", els.findInput?.value || navState.findQuery);
  });

  els.findInput?.addEventListener("input", () => {
    const query = els.findInput.value;
    navState.findQuery = query.trim();
    if (findDebounceTimer) clearTimeout(findDebounceTimer);
    if (!navState.findQuery) {
      sendFindCommand("clear", "");
      return;
    }
    findDebounceTimer = setTimeout(() => {
      sendFindCommand("search", query);
    }, 120);
  });

  els.findInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (findDebounceTimer) clearTimeout(findDebounceTimer);
      const q = els.findInput.value.trim();
      if (!q) return;
      if (q !== navState.findQuery || navState.findTotal === 0) {
        sendFindCommand("search", q);
      } else {
        sendFindCommand(event.shiftKey ? "prev" : "next", q);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setFindBarOpen(false);
    }
  });

  els.btnA11yInfo?.addEventListener("click", () => {
    setA11yDrawerOpen(!navState.a11yDrawerOpen);
  });

  els.btnCloseA11y?.addEventListener("click", () => {
    setA11yDrawerOpen(false);
  });

  els.jumpArtForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const raw = (els.jumpArtInput?.value || "").trim();
    if (!raw) return;
    const match = findArticleMatch(navState.normAnalysis.articles, raw);
    if (match) {
      jumpToNodeOrArticle({ nodeId: match.id, artQuery: raw });
    } else {
      jumpToNodeOrArticle({ artQuery: raw });
    }
    els.jumpArtInput?.select();
  });

  els.btnOutline?.addEventListener("click", () => {
    setOutlineDrawerOpen(!navState.outlineDrawerOpen);
  });

  els.btnCloseOutline?.addEventListener("click", () => {
    setOutlineDrawerOpen(false);
  });

  for (const btn of els.outlineTabBtns) {
    btn.addEventListener("click", () => {
      navState.outlineTab = btn.dataset.outlineTab === "articles" ? "articles" : "structure";
      renderOutlineDrawer();
    });
  }

  els.outlineFilter?.addEventListener("input", () => {
    navState.outlineFilterQuery = els.outlineFilter.value || "";
    const artKey = normalizeArticleLookupKey(navState.outlineFilterQuery);
    if (artKey && navState.outlineTab === "structure" && navState.normAnalysis.articles.length > 0) {
      navState.outlineTab = "articles";
    }
    renderOutlineDrawer();
  });

  els.outlineFilter?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const raw = (els.outlineFilter.value || "").trim();
      if (!raw) return;
      const match = findArticleMatch(navState.normAnalysis.articles, raw);
      if (match) {
        jumpToNodeOrArticle({ nodeId: match.id, artQuery: raw });
        setOutlineDrawerOpen(false);
        return;
      }
      const firstBtn = els.outlineList?.querySelector(".drawer-item-main");
      if (firstBtn) firstBtn.click();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOutlineDrawerOpen(false);
    }
  });

  els.btnXray?.addEventListener("click", () => {
    setXrayDrawerOpen(!navState.xrayDrawerOpen);
  });

  els.btnCloseXray?.addEventListener("click", () => {
    setXrayDrawerOpen(false);
  });

  for (const btn of els.xrayFilterBtns) {
    btn.addEventListener("click", () => {
      navState.xrayFilter = btn.dataset.xrayFilter || "all";
      renderXrayDrawer();
    });
  }

  const toggleHistoryHighlight = () => {
    const next = !navState.prefs.highlightHistory;
    updateAccessibilityPrefs({ highlightHistory: next });
    showToast(
      next ? "Destaque visual de alterações ativado." : "Destaque visual de alterações desativado.",
      next ? "success" : "default"
    );
  };

  els.btnHistoryToggle?.addEventListener("click", toggleHistoryHighlight);
  els.btnXrayHistory?.addEventListener("click", toggleHistoryHighlight);

  els.btnTtsPlay?.addEventListener("click", () => {
    handleToggleSpeechPlay();
  });

  els.btnTtsStop?.addEventListener("click", () => {
    stopSpeech();
  });

  els.ttsRate?.addEventListener("change", () => {
    updateAccessibilityPrefs({ speechRate: normalizeSpeechRate(els.ttsRate.value) });
  });

  for (const btn of els.themeChoiceBtns) {
    btn.addEventListener("click", () => {
      updateAccessibilityPrefs({ theme: normalizeTheme(btn.dataset.themeChoice) });
    });
  }

  els.btnToggleSpacing?.addEventListener("click", () => {
    updateAccessibilityPrefs({ comfortableSpacing: !navState.prefs.comfortableSpacing });
  });

  els.btnToggleGuide?.addEventListener("click", () => {
    updateAccessibilityPrefs({ readingGuide: !navState.prefs.readingGuide });
  });

  els.btnA11yReset?.addEventListener("click", () => {
    stopSpeech();
    updateAccessibilityPrefs({ ...DEFAULT_SIDEPANEL_PREFS });
    showToast("Padrões de acessibilidade restaurados.", "success");
  });

  els.footerLink?.addEventListener("click", (event) => {
    event.preventDefault();
    openExternalTab(PROJECT_GITHUB_URL);
  });

  window.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey || event.altKey || !event.deltaY) return;
      event.preventDefault();
      const now = Date.now();
      if (now - lastWheelZoomAt < WHEEL_ZOOM_THROTTLE_MS) return;
      lastWheelZoomAt = now;
      stepFontScale(event.deltaY < 0 ? 1 : -1);
    },
    { passive: false }
  );

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = String(event.key || "").toLowerCase();
      if (key === "f") {
        event.preventDefault();
        setFindBarOpen(true);
        return;
      }
      if (key === "+" || key === "=") {
        event.preventDefault();
        stepFontScale(1);
        return;
      }
      if (key === "-") {
        event.preventDefault();
        stepFontScale(-1);
        return;
      }
      if (key === "0") {
        event.preventDefault();
        if (navState.prefs.fontScale !== DEFAULT_FONT_SCALE) {
          updateAccessibilityPrefs({ fontScale: DEFAULT_FONT_SCALE });
        }
        return;
      }
    }
    if (event.key === "Escape") {
      if (navState.findOpen) {
        setFindBarOpen(false);
      } else if (navState.outlineDrawerOpen) {
        setOutlineDrawerOpen(false);
      } else if (navState.xrayDrawerOpen) {
        setXrayDrawerOpen(false);
      } else if (navState.a11yDrawerOpen) {
        setA11yDrawerOpen(false);
      } else if (navState.drawerOpen) {
        setDrawerOpen(false);
      }
    }
  });

  els.btnToggleFavorite?.addEventListener("click", () => {
    handleToggleCurrentFavorite();
  });

  els.btnFavorites?.addEventListener("click", () => {
    setDrawerOpen(!navState.drawerOpen);
  });

  els.btnCloseDrawer?.addEventListener("click", () => {
    setDrawerOpen(false);
  });

  els.btnOpenTab?.addEventListener("click", (event) => {
    if (event.altKey) {
      const editUrl = buildAdmEditUrl(navState.currentUrl);
      if (editUrl) {
        openExternalTab(editUrl);
        return;
      }
    }
    const safeUrl = isAllowedLegislacaoUrl(navState.currentUrl)
      ? navState.currentUrl
      : LEGISLACAO_COMPILADA_HOME_URL;
    openExternalTab(safeUrl);
  });

  els.btnFontDec?.addEventListener("click", () => {
    updateAccessibilityPrefs({
      fontScale: clampFontScale(navState.prefs.fontScale - FONT_SCALE_STEP),
    });
  });

  els.btnFontReset?.addEventListener("click", () => {
    if (navState.prefs.fontScale !== DEFAULT_FONT_SCALE) {
      updateAccessibilityPrefs({ fontScale: DEFAULT_FONT_SCALE });
    }
  });

  els.btnFontInc?.addEventListener("click", () => {
    updateAccessibilityPrefs({
      fontScale: clampFontScale(navState.prefs.fontScale + FONT_SCALE_STEP),
    });
  });

  els.btnThemeToggle?.addEventListener("click", () => {
    const isDarkLike = navState.prefs.theme === "dark" || navState.prefs.theme === "high-contrast";
    updateAccessibilityPrefs({ theme: isDarkLike ? "light" : "dark" });
  });

  window.addEventListener("message", (event) => {
    if (!els.frame || event.source !== els.frame.contentWindow) return;
    if (!ALLOWED_READER_ORIGINS.has(event.origin)) return;
    const data = event.data;
    if (!data || typeof data !== "object") return;

    if (data.type === READER_MESSAGE_TYPE) {
      syncNavigationFromFrame(data);
      return;
    }

    if (data.type === OPEN_EXTERNAL_MESSAGE_TYPE) {
      const safeExternal = sanitizeExternalUrl(data.url);
      if (safeExternal) {
        openExternalTab(safeExternal);
      }
      return;
    }

    if (data.type === FIND_RESULT_MESSAGE_TYPE) {
      if (navState.findOpen) {
        updateFindUi(data.total, data.activeIndex);
      }
      return;
    }

    if (data.type === OPEN_FIND_MESSAGE_TYPE) {
      setFindBarOpen(true);
      return;
    }

    if (data.type === STEP_FONT_SCALE_MESSAGE_TYPE) {
      if (data.reset) {
        if (navState.prefs.fontScale !== DEFAULT_FONT_SCALE) {
          updateAccessibilityPrefs({ fontScale: DEFAULT_FONT_SCALE });
        }
      } else if (typeof data.delta === "number") {
        stepFontScale(data.delta);
      }
      return;
    }

    if (data.type === READABLE_TEXT_MESSAGE_TYPE) {
      if (!speechState.pendingRequestId || data.requestId !== speechState.pendingRequestId) return;
      if (speechState.pendingTimeout) {
        clearTimeout(speechState.pendingTimeout);
        speechState.pendingTimeout = null;
      }
      speechState.pendingRequestId = "";
      startSpeechWithText(data.text || "", data.source || "page");
      return;
    }

    if (data.type === NORM_ANALYSIS_MESSAGE_TYPE) {
      handleNormAnalysis(data);
      return;
    }

    if (data.type === JUMP_RESULT_MESSAGE_TYPE) {
      if (!data.found && data.artQuery) {
        showToast(`Artigo "${data.artQuery}" não encontrado nesta norma.`);
      }
      return;
    }

    if (data.type === CITE_DEVICE_MESSAGE_TYPE) {
      handleCiteDevice(data.mode || "copy", data.device);
    }
  });

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type === "SIDEPANEL_NAVIGATE") {
        if (isAllowedLegislacaoUrl(message.url)) {
          navigateTo(message.url, message.title || DEFAULT_PANEL_TITLE);
          setDrawerOpen(false);
        } else if (message.url) {
          openExternalTab(message.url);
        }
      }
    });
  }

  if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if ((areaName === "sync" || areaName === "local") && isFavoritesStorageChange(changes)) {
        refreshFavorites();
      }
      if (areaName === "local" && changes?.[SIDEPANEL_PREFS_KEY]?.newValue) {
        applyPanelAccessibilityUi(changes[SIDEPANEL_PREFS_KEY].newValue);
      }
      if (areaName === "local" && changes?.[CACHE_STORAGE_KEY]) {
        refreshCachedNorms();
      }
    });
  }
}

async function init() {
  bindEvents();
  refreshSpeechVoices();
  updateSpeechUi();
  await sendRuntimeMessage({ type: "ENSURE_SIDEPANEL_RULES" });

  const [targetResp, prefs, panelWinId] = await Promise.all([
    sendRuntimeMessage({ type: "SIDEPANEL_GET_TARGET" }),
    readSidePanelPrefs(),
    resolvePanelWindowId(),
    refreshFavorites(),
    refreshCachedNorms(),
  ]);

  navState.panelWindowId = panelWinId;
  applyPanelAccessibilityUi(prefs);

  const initialUrl = isAllowedLegislacaoUrl(targetResp?.target?.url)
    ? targetResp.target.url
    : LEGISLACAO_COMPILADA_HOME_URL;
  const initialTitle = targetResp?.target?.title || DEFAULT_PANEL_TITLE;
  navigateTo(initialUrl, initialTitle);
}

init();
