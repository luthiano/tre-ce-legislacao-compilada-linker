/**
 * Preferências de acessibilidade do painel lateral (tamanho da fonte, tema de leitura,
 * espaçamento confortável, guia de leitura e velocidade de voz nativa).
 * Persistidas em chrome.storage.local para aplicação imediata em novas páginas e reaberturas.
 */

export const SIDEPANEL_PREFS_KEY = "tre_ce_sidepanel_prefs_v1";
export const MIN_FONT_SCALE = 80;
export const MAX_FONT_SCALE = 160;
export const FONT_SCALE_STEP = 10;
export const DEFAULT_FONT_SCALE = 100;
export const DEFAULT_THEME = "light";
export const VALID_THEMES = Object.freeze(["light", "sepia", "dark", "high-contrast"]);
export const DEFAULT_SPEECH_RATE = 1;
export const VALID_SPEECH_RATES = Object.freeze([0.85, 1, 1.25, 1.5, 1.75]);

export const DEFAULT_SIDEPANEL_PREFS = Object.freeze({
  fontScale: DEFAULT_FONT_SCALE,
  theme: DEFAULT_THEME,
  comfortableSpacing: false,
  readingGuide: false,
  speechRate: DEFAULT_SPEECH_RATE,
  highlightHistory: false,
});

function getDefaultStorage(storageOverride) {
  if (storageOverride) return storageOverride;
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    return chrome.storage.local;
  }
  return null;
}

export function clampFontScale(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_FONT_SCALE;
  const snapped = Math.round(num / FONT_SCALE_STEP) * FONT_SCALE_STEP;
  return Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, snapped));
}

export function normalizeTheme(value) {
  const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
  return VALID_THEMES.includes(clean) ? clean : DEFAULT_THEME;
}

export function normalizeSpeechRate(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SPEECH_RATE;
  let closest = DEFAULT_SPEECH_RATE;
  let minDiff = Infinity;
  for (const rate of VALID_SPEECH_RATES) {
    const diff = Math.abs(rate - num);
    if (diff < minDiff) {
      minDiff = diff;
      closest = rate;
    }
  }
  return closest;
}

export function normalizeSidePanelPrefs(raw) {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SIDEPANEL_PREFS };
  }
  return {
    fontScale: clampFontScale(raw.fontScale),
    theme: normalizeTheme(raw.theme),
    comfortableSpacing: Boolean(raw.comfortableSpacing),
    readingGuide: Boolean(raw.readingGuide),
    speechRate: normalizeSpeechRate(raw.speechRate),
    highlightHistory: Boolean(raw.highlightHistory),
  };
}

export async function readSidePanelPrefs(storageOverride) {
  const storage = getDefaultStorage(storageOverride);
  if (!storage) return { ...DEFAULT_SIDEPANEL_PREFS };
  try {
    const data = await storage.get(SIDEPANEL_PREFS_KEY);
    return normalizeSidePanelPrefs(data?.[SIDEPANEL_PREFS_KEY]);
  } catch {
    return { ...DEFAULT_SIDEPANEL_PREFS };
  }
}

export async function writeSidePanelPrefs(prefs, storageOverride) {
  const normalized = normalizeSidePanelPrefs(prefs);
  const storage = getDefaultStorage(storageOverride);
  if (storage) {
    try {
      await storage.set({ [SIDEPANEL_PREFS_KEY]: normalized });
    } catch {
      // ignora erro transitório de storage
    }
  }
  return normalized;
}
