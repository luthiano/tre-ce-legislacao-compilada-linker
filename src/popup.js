/**
 * Controlador do popup da extensão (Manifest V3).
 * Renderização 100% segura via DOM APIs (textContent e createElement, sem HTML dinâmico).
 */

import {
  DEFAULT_RECENT_COUNTS,
  YEAR_GROUPS,
  fetchNormsByGroupYears,
  fetchRecentNorms,
  mergeNorms,
} from "./api.js";
import { isCacheFresh, readCache, writeCache } from "./cache.js";
import { copyNormLink } from "./clipboard.js";
import { getSelectedTextFromActiveTab, insertLinkIntoActiveTab } from "./inserter.js";
import {
  ORIGINS,
  ORIGIN_META,
  extractYearsFromQuery,
  formatSyncDate,
  normalizeNumeroAbbreviation,
  sanitizeHttpsUrl,
  searchNorms,
} from "./utils.js";

const MAX_RENDERED_ITEMS = 80;
const EMENTA_EXPAND_THRESHOLD = 145;
const GITHUB_REPO_URL = "https://github.com/luthiano/tre-ce-legislacao-compilada-linker";
const OPEN_DATA_DOCS_URL = "https://apps.tre-ce.jus.br/tre/api/get-docs/docs#/";

const urlParams = new URLSearchParams(window.location.search);
const isSeiWindowMode = urlParams.get("mode") === "sei";
const parsedTabId = Number.parseInt(urlParams.get("tabId") || "", 10);
const targetTabId = Number.isFinite(parsedTabId) ? parsedTabId : null;

const state = {
  allItems: [],
  availableYearsByGroup: { portarias: [], resolucoes: [], provimentos: [] },
  loadedYearsByGroup: { portarias: [], resolucoes: [], provimentos: [] },
  updatedAt: null,
  query: "",
  origin: ORIGINS.ALL,
  loading: false,
  refreshing: false,
  loadingHistory: false,
  progressText: "",
  bannerMessage: "",
  errorMessage: "",
};

const els = {
  syncStatus: document.getElementById("sync-status"),
  refreshBtn: document.getElementById("refresh-btn"),
  searchInput: document.getElementById("search-input"),
  clearSearchBtn: document.getElementById("clear-search-btn"),
  chips: Array.from(document.querySelectorAll(".chip[data-origin]")),
  cacheBanner: document.getElementById("cache-banner"),
  cacheBannerText: document.getElementById("cache-banner-text"),
  resultsMeta: document.getElementById("results-meta"),
  stateLoading: document.getElementById("state-loading"),
  stateError: document.getElementById("state-error"),
  errorDetail: document.getElementById("error-detail"),
  retryBtn: document.getElementById("retry-btn"),
  stateEmpty: document.getElementById("state-empty"),
  emptyDetail: document.getElementById("empty-detail"),
  resultsList: document.getElementById("results-list"),
  toast: document.getElementById("toast"),
  githubRepoLink: document.getElementById("github-repo-link"),
  openDataLink: document.getElementById("open-data-link"),
};

let toastTimer = null;
const pendingGroupYearKeys = new Set();

function showToast(message, variant = "default") {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.remove("is-success", "is-warn");
  if (variant === "success") els.toast.classList.add("is-success");
  if (variant === "warn") els.toast.classList.add("is-warn");
  els.toast.hidden = false;

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2800);
}

function setBanner(message) {
  state.bannerMessage = message || "";
  if (!els.cacheBanner || !els.cacheBannerText) return;
  if (state.bannerMessage) {
    els.cacheBannerText.textContent = state.bannerMessage;
    els.cacheBanner.hidden = false;
  } else {
    els.cacheBannerText.textContent = "";
    els.cacheBanner.hidden = true;
  }
}

function getRelevantGroupsForOrigin(origin) {
  if (origin === ORIGINS.ALL) {
    return [YEAR_GROUPS.PORTARIAS, YEAR_GROUPS.RESOLUCOES, YEAR_GROUPS.PROVIMENTOS];
  }
  const meta = ORIGIN_META[origin];
  return meta ? [meta.yearGroup] : [YEAR_GROUPS.PORTARIAS];
}

function getUnloadedPlanForOrigin(origin) {
  const groups = getRelevantGroupsForOrigin(origin);
  const plan = {};
  let totalYears = 0;

  for (const g of groups) {
    const avail = state.availableYearsByGroup[g] || [];
    const loadedSet = new Set(state.loadedYearsByGroup[g] || []);
    const missing = avail.filter((y) => !loadedSet.has(y));
    if (missing.length > 0) {
      plan[g] = missing;
      totalYears += missing.length;
    }
  }
  return { plan, totalYears };
}

function mergeYearsMap(base, incoming) {
  const out = {
    [YEAR_GROUPS.PORTARIAS]: [],
    [YEAR_GROUPS.RESOLUCOES]: [],
    [YEAR_GROUPS.PROVIMENTOS]: [],
  };
  for (const g of Object.keys(out)) {
    out[g] = Array.from(new Set([...(base?.[g] || []), ...(incoming?.[g] || [])])).sort(
      (a, b) => Number(b) - Number(a)
    );
  }
  return out;
}

function updateSyncStatus() {
  if (!els.syncStatus) return;
  if (state.progressText) {
    els.syncStatus.textContent = state.progressText;
  } else if (state.refreshing) {
    els.syncStatus.textContent = "Atualizando base...";
  } else if (state.updatedAt) {
    els.syncStatus.textContent = `Atualizado em ${formatSyncDate(state.updatedAt)}`;
  } else {
    els.syncStatus.textContent = "Sem cache local";
  }

  if (els.refreshBtn) {
    const busy = state.refreshing || state.loading || state.loadingHistory;
    els.refreshBtn.disabled = busy;
    els.refreshBtn.classList.toggle("is-spinning", busy);
  }
}

function updateChipCounts() {
  const counts = {
    [ORIGINS.ALL]: state.allItems.length,
    [ORIGINS.TRE_CE]: 0,
    [ORIGINS.CRE]: 0,
    [ORIGINS.CONJUNTAS]: 0,
    [ORIGINS.RESOLUCOES]: 0,
    [ORIGINS.PROVIMENTOS]: 0,
  };

  for (const item of state.allItems) {
    if (counts[item.origin] !== undefined) {
      counts[item.origin] += 1;
    }
  }

  for (const chip of els.chips) {
    const origin = chip.dataset.origin;
    const isActive = origin === state.origin;
    chip.classList.toggle("is-active", isActive);
    chip.setAttribute("aria-selected", String(isActive));

    const badge = chip.querySelector(".chip-count");
    if (badge) {
      badge.textContent = state.allItems.length > 0 ? `(${counts[origin] ?? 0})` : "";
    }
  }
}

function createExternalIconSvg() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");

  const path = document.createElementNS(svgNS, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute(
    "d",
    "M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"
  );
  svg.appendChild(path);
  return svg;
}

function openExternalUrl(rawUrl) {
  const safeUrl = sanitizeHttpsUrl(rawUrl);
  if (!safeUrl) {
    showToast("URL oficial indisponível.", "warn");
    return;
  }
  if (typeof chrome !== "undefined" && chrome.tabs && typeof chrome.tabs.create === "function") {
    chrome.tabs.create({ url: safeUrl });
  } else {
    window.open(safeUrl, "_blank", "noopener,noreferrer");
  }
}

async function handleCopy(item) {
  const normalizedItem = { ...item, rotulo: normalizeNumeroAbbreviation(item.rotulo) };
  const res = await copyNormLink(normalizedItem);
  if (res.ok) {
    showToast("Link clicável copiado!", "success");
  } else {
    showToast(res.error || "Não foi possível copiar o link.", "warn");
  }
}

async function handleInsert(item) {
  const normalizedItem = { ...item, rotulo: normalizeNumeroAbbreviation(item.rotulo) };

  const preCopy = await copyNormLink(normalizedItem);
  const result = await insertLinkIntoActiveTab(normalizedItem, targetTabId);

  if (result.inserted) {
    showToast("Link inserido no editor ativo!", "success");
    if (isSeiWindowMode && targetTabId !== null) {
      try {
        chrome.runtime.sendMessage({ type: "FOCUS_TAB", tabId: targetTabId });
      } catch {
        // ignora
      }
      setTimeout(() => window.close(), 450);
    }
    return;
  }

  if (preCopy.ok) {
    showToast("Link copiado. Pressione Ctrl+V para colar.", "warn");
  } else {
    const copyRes = await copyNormLink(normalizedItem);
    if (copyRes.ok) {
      showToast("Link copiado. Pressione Ctrl+V para colar.", "warn");
    } else {
      showToast("Não foi possível inserir nem copiar o link.", "warn");
    }
  }
}

function createNormCard(item) {
  const li = document.createElement("li");
  li.className = "card";

  const header = document.createElement("div");
  header.className = "card-header";

  const title = document.createElement("h2");
  title.className = "card-title";
  title.textContent = item.rotulo;

  const badgesWrap = document.createElement("div");
  badgesWrap.className = "card-badges";

  if (item.isSpecial) {
    const specialBadge = document.createElement("span");
    specialBadge.className = "badge badge-special";
    specialBadge.textContent = "Especial";
    badgesWrap.appendChild(specialBadge);
  }

  if (item.situacao && /revogad|sem efeito|n[aã]o utilizada/i.test(item.situacao)) {
    const statusBadge = document.createElement("span");
    statusBadge.className = "badge badge-status-warn";
    statusBadge.textContent = item.situacao;
    badgesWrap.appendChild(statusBadge);
  }

  const badge = document.createElement("span");
  const meta = ORIGIN_META[item.origin] || ORIGIN_META[ORIGINS.TRE_CE];
  badge.className = `badge badge-${item.origin}`;
  badge.textContent = meta.badgeLabel;
  badgesWrap.appendChild(badge);

  header.appendChild(title);
  header.appendChild(badgesWrap);
  li.appendChild(header);

  const ementaText = item.ementa || item.titulo || "Sem ementa informada na API pública.";
  const ementa = document.createElement("p");
  ementa.className = "card-ementa";
  ementa.textContent = ementaText;
  li.appendChild(ementa);

  if (ementaText.length > EMENTA_EXPAND_THRESHOLD) {
    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "btn-expand";
    expandBtn.textContent = "Ver mais";
    expandBtn.setAttribute("aria-expanded", "false");
    expandBtn.addEventListener("click", () => {
      const expanded = ementa.classList.toggle("is-expanded");
      expandBtn.textContent = expanded ? "Ver menos" : "Ver mais";
      expandBtn.setAttribute("aria-expanded", String(expanded));
    });
    li.appendChild(expandBtn);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn-primary";
  copyBtn.textContent = "Copiar link";
  copyBtn.addEventListener("click", () => handleCopy(item));

  const insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "btn-secondary";
  insertBtn.textContent = "Inserir";
  insertBtn.title = "Inserir no editor ativo (ou copiar automaticamente)";
  insertBtn.addEventListener("click", () => handleInsert(item));

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "btn-icon";
  openBtn.title = "Abrir norma oficial em nova aba";
  openBtn.setAttribute("aria-label", `Abrir ${item.rotulo} em nova aba`);
  openBtn.appendChild(createExternalIconSvg());
  openBtn.addEventListener("click", () => openExternalUrl(item.url));

  actions.appendChild(copyBtn);
  actions.appendChild(insertBtn);
  actions.appendChild(openBtn);
  li.appendChild(actions);

  return li;
}

function renderResultsMeta(total, shown) {
  els.resultsMeta.replaceChildren();

  const textSpan = document.createElement("span");
  textSpan.textContent =
    total > shown
      ? `Mostrando ${shown} de ${total} normas`
      : `${total} ${total === 1 ? "norma encontrada" : "normas encontradas"}`;
  els.resultsMeta.appendChild(textSpan);

  const { plan, totalYears } = getUnloadedPlanForOrigin(state.origin);
  if (totalYears > 0 && !state.loadingHistory) {
    const batchPlan = {};
    for (const [g, years] of Object.entries(plan)) {
      batchPlan[g] = years.slice(0, 5);
    }
    const batchYears = Object.values(batchPlan).flat();
    const oldest = batchYears.reduce((min, y) => (Number(y) < Number(min) ? y : min), batchYears[0]);
    const newest = batchYears.reduce((max, y) => (Number(y) > Number(max) ? y : max), batchYears[0]);
    const rangeLabel = oldest === newest ? oldest : `${oldest}–${newest}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-link-inline";
    btn.textContent = `Carregar anteriores (${rangeLabel})`;
    btn.title = "Baixar normas de anos anteriores para o cache local";
    btn.addEventListener("click", () => loadAdditionalPlan(batchPlan, { announce: true }));
    els.resultsMeta.appendChild(btn);
  }
}

function render() {
  updateSyncStatus();
  updateChipCounts();

  if (els.clearSearchBtn) {
    els.clearSearchBtn.hidden = !state.query;
  }

  if (state.loading && state.allItems.length === 0) {
    els.stateLoading.hidden = false;
    els.stateError.hidden = true;
    els.stateEmpty.hidden = true;
    els.resultsMeta.hidden = true;
    els.resultsList.replaceChildren();
    return;
  }

  if (state.errorMessage && state.allItems.length === 0) {
    els.stateLoading.hidden = true;
    els.stateError.hidden = false;
    els.errorDetail.textContent = state.errorMessage;
    els.stateEmpty.hidden = true;
    els.resultsMeta.hidden = true;
    els.resultsList.replaceChildren();
    return;
  }

  els.stateLoading.hidden = true;
  els.stateError.hidden = true;

  const { total, items } = searchNorms(state.allItems, {
    query: state.query,
    origin: state.origin,
    limit: MAX_RENDERED_ITEMS,
  });

  if (total === 0) {
    els.stateEmpty.hidden = false;
    const { totalYears } = getUnloadedPlanForOrigin(state.origin);
    if (els.emptyDetail) {
      els.emptyDetail.textContent =
        totalYears > 0
          ? "Nenhum item nos anos carregados. Digite o ano completo (ex.: 2019) ou carregue anos anteriores."
          : "Tente outro número (ex.: 312/2026), termo da ementa ou mude o filtro.";
    }
    els.resultsMeta.hidden = totalYears === 0;
    if (totalYears > 0) {
      renderResultsMeta(0, 0);
    }
    els.resultsList.replaceChildren();
    return;
  }

  els.stateEmpty.hidden = true;
  els.resultsMeta.hidden = false;
  renderResultsMeta(total, items.length);

  const fragment = document.createDocumentFragment();
  for (const item of items) {
    fragment.appendChild(createNormCard(item));
  }
  els.resultsList.replaceChildren(fragment);
}

async function loadAdditionalPlan(rawPlan, { announce = false } = {}) {
  const filteredPlan = {};
  const addedKeys = [];

  for (const [group, years] of Object.entries(rawPlan || {})) {
    const avail = state.availableYearsByGroup[group] || [];
    const loadedSet = new Set(state.loadedYearsByGroup[group] || []);
    const missing = (years || []).filter((y) => {
      const k = `${group}:${y}`;
      return avail.includes(y) && !loadedSet.has(y) && !pendingGroupYearKeys.has(k);
    });
    if (missing.length > 0) {
      filteredPlan[group] = missing;
      for (const y of missing) {
        const k = `${group}:${y}`;
        pendingGroupYearKeys.add(k);
        addedKeys.push(k);
      }
    }
  }

  if (addedKeys.length === 0) return;

  state.loadingHistory = true;
  state.progressText = "Carregando anos anteriores...";
  render();

  try {
    const result = await fetchNormsByGroupYears(filteredPlan, {
      concurrency: 4,
      onProgress: ({ completed, total, year }) => {
        state.progressText = `Carregando ${year} (${completed}/${total})...`;
        updateSyncStatus();
      },
    });

    state.allItems = mergeNorms(state.allItems, result.items);
    state.loadedYearsByGroup = mergeYearsMap(
      state.loadedYearsByGroup,
      result.loadedYearsByGroup
    );
    state.updatedAt = Date.now();

    await writeCache(state.allItems, {
      updatedAt: state.updatedAt,
      availableYearsByGroup: state.availableYearsByGroup,
      loadedYearsByGroup: state.loadedYearsByGroup,
    });

    if (result.failedRequests.length > 0) {
      setBanner(
        `Carga parcial: ${result.failedRequests.length} consulta(s) oscilaram. Demais normas disponíveis.`
      );
    } else if (announce) {
      setBanner("");
      showToast(`Anos anteriores carregados (${state.allItems.length} normas no cache).`, "success");
    }
  } catch (err) {
    const msg = err?.message || "Falha ao carregar anos anteriores.";
    setBanner(`Não foi possível carregar anos anteriores (${msg}).`);
  } finally {
    for (const k of addedKeys) pendingGroupYearKeys.delete(k);
    state.loadingHistory = false;
    state.progressText = "";
    render();
  }
}

async function syncFromApi({ manual = false } = {}) {
  const hasExistingCache = state.allItems.length > 0;
  state.loading = !hasExistingCache;
  state.refreshing = true;
  state.errorMessage = "";
  state.progressText = "Consultando normas recentes...";
  if (manual) {
    setBanner("");
  }
  render();

  try {
    const result = await fetchRecentNorms({
      recentCounts: DEFAULT_RECENT_COUNTS,
      onProgress: ({ completed, total, year }) => {
        state.progressText = `Sincronizando ${year} (${completed}/${total})...`;
        updateSyncStatus();
      },
    });

    const refreshedSets = {
      [YEAR_GROUPS.PORTARIAS]: new Set(result.loadedYearsByGroup[YEAR_GROUPS.PORTARIAS] || []),
      [YEAR_GROUPS.RESOLUCOES]: new Set(result.loadedYearsByGroup[YEAR_GROUPS.RESOLUCOES] || []),
      [YEAR_GROUPS.PROVIMENTOS]: new Set(result.loadedYearsByGroup[YEAR_GROUPS.PROVIMENTOS] || []),
    };
    const preservedOlder = state.allItems.filter((item) => {
      const grp = ORIGIN_META[item.origin]?.yearGroup || YEAR_GROUPS.PORTARIAS;
      return !refreshedSets[grp].has(item.ano);
    });

    state.allItems = mergeNorms(preservedOlder, result.items);
    state.availableYearsByGroup = result.availableYearsByGroup;
    state.loadedYearsByGroup = mergeYearsMap(
      state.loadedYearsByGroup,
      result.loadedYearsByGroup
    );
    state.updatedAt = result.fetchedAt;

    await writeCache(state.allItems, {
      updatedAt: state.updatedAt,
      availableYearsByGroup: state.availableYearsByGroup,
      loadedYearsByGroup: state.loadedYearsByGroup,
    });

    if (result.failedRequests.length > 0) {
      setBanner(
        `Sincronização parcial: ${result.failedRequests.length} consulta(s) oscilaram. Demais normas disponíveis.`
      );
    } else {
      setBanner("");
    }

    if (manual) {
      showToast(`Base atualizada (${state.allItems.length} normas).`, "success");
    }
  } catch (err) {
    const msg =
      err?.message ||
      "A API pública do TRE-CE não respondeu. Tente novamente em instantes.";

    if (hasExistingCache) {
      setBanner(
        `Não foi possível atualizar agora (${msg}). Exibindo cache salvo em ${formatSyncDate(state.updatedAt)}.`
      );
      if (manual) {
        showToast("Falha na atualização. Mantendo base em cache.", "warn");
      }
    } else {
      state.errorMessage = `${msg} Verifique sua conexão ou tente novamente em instantes.`;
    }
  } finally {
    state.loading = false;
    state.refreshing = false;
    state.progressText = "";
    render();
  }
}

function maybeFetchMentionedYears(query) {
  const years = extractYearsFromQuery(query);
  if (years.length === 0) return;

  const plan = {};
  let hasMissing = false;
  for (const g of [YEAR_GROUPS.PORTARIAS, YEAR_GROUPS.RESOLUCOES, YEAR_GROUPS.PROVIMENTOS]) {
    const avail = state.availableYearsByGroup[g] || [];
    const loadedSet = new Set(state.loadedYearsByGroup[g] || []);
    const missing = years.filter((y) => avail.includes(y) && !loadedSet.has(y));
    if (missing.length > 0) {
      plan[g] = missing;
      hasMissing = true;
    }
  }

  if (hasMissing) {
    loadAdditionalPlan(plan, { announce: false });
  }
}

function bindEvents() {
  els.searchInput.addEventListener("input", (event) => {
    state.query = event.target.value;
    render();
    maybeFetchMentionedYears(state.query);
  });

  els.clearSearchBtn.addEventListener("click", () => {
    state.query = "";
    els.searchInput.value = "";
    els.searchInput.focus();
    render();
  });

  for (const chip of els.chips) {
    chip.addEventListener("click", () => {
      state.origin = chip.dataset.origin || ORIGINS.ALL;
      render();
      els.searchInput.focus();
    });
  }

  els.refreshBtn.addEventListener("click", () => {
    syncFromApi({ manual: true });
  });

  els.retryBtn.addEventListener("click", () => {
    syncFromApi({ manual: true });
  });

  if (els.githubRepoLink) {
    els.githubRepoLink.addEventListener("click", (event) => {
      event.preventDefault();
      openExternalUrl(GITHUB_REPO_URL);
    });
  }

  if (els.openDataLink) {
    els.openDataLink.addEventListener("click", (event) => {
      event.preventDefault();
      openExternalUrl(OPEN_DATA_DOCS_URL);
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && document.activeElement !== els.searchInput) {
      event.preventDefault();
      els.searchInput.focus();
    } else if (event.key === "Escape" && state.query) {
      event.preventDefault();
      state.query = "";
      els.searchInput.value = "";
      render();
    }
  });
}

async function init() {
  bindEvents();
  els.searchInput.focus();

  const [selectedText, cached] = await Promise.all([
    getSelectedTextFromActiveTab(targetTabId),
    readCache(),
  ]);

  if (selectedText && !state.query) {
    const normalizedSelection = normalizeNumeroAbbreviation(selectedText);
    state.query = normalizedSelection;
    els.searchInput.value = normalizedSelection;
    els.searchInput.select();
  }

  if (cached && cached.items.length > 0) {
    state.allItems = cached.items;
    state.availableYearsByGroup = cached.availableYearsByGroup;
    state.loadedYearsByGroup = cached.loadedYearsByGroup;
    state.updatedAt = cached.updatedAt;
    render();

    if (state.query) {
      maybeFetchMentionedYears(state.query);
    }

    if (!isCacheFresh(cached)) {
      await syncFromApi({ manual: false });
      if (state.query) maybeFetchMentionedYears(state.query);
    }
    return;
  }

  await syncFromApi({ manual: false });
  if (state.query) {
    maybeFetchMentionedYears(state.query);
  }
}

init();
