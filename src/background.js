/**
 * Service Worker MV3 leve.
 * Responsabilidades:
 * 1. Abrir/focar a janela de busca quando acionada pelo editor do SEI (botão na barra ou Alt+Shift+L).
 * 2. Registrar regras declarativas (declarativeNetRequest) estritamente para o iframe do painel lateral
 *    carregar a Legislação Compilada do TRE-CE (removendo X-Frame-Options apenas para a extensão/portal).
 * 3. Coordenar a URL alvo do painel lateral (sidePanel) e oferecer menu de contexto / atalho dedicado.
 */

import {
  LEGISLACAO_COMPILADA_HOME_URL,
  isAllowedLegislacaoUrl,
  sanitizeText,
} from "./utils.js";

const POPUP_WIDTH = 416;
const POPUP_HEIGHT = 610;
const SEARCH_WIN_KEY = "tre_ce_search_window_id";
const SIDEPANEL_TARGET_KEY = "tre_ce_sidepanel_target_v1";
const CONTEXT_MENU_SIDEPANEL_ID = "tre_ce_open_sidepanel";

const DNR_RULE_PORTAL_ID = 1001;
const DNR_RULE_FILES_ID = 1002;

async function getSavedWindowId() {
  try {
    if (chrome.storage?.session) {
      const data = await chrome.storage.session.get(SEARCH_WIN_KEY);
      return typeof data?.[SEARCH_WIN_KEY] === "number" ? data[SEARCH_WIN_KEY] : null;
    }
  } catch {
    // ignora
  }
  return null;
}

async function setSavedWindowId(winId) {
  try {
    if (chrome.storage?.session) {
      if (typeof winId === "number") {
        await chrome.storage.session.set({ [SEARCH_WIN_KEY]: winId });
      } else {
        await chrome.storage.session.remove(SEARCH_WIN_KEY);
      }
    }
  } catch {
    // ignora
  }
}

export async function ensureSidePanelHeaderRules() {
  if (!chrome.declarativeNetRequest?.updateDynamicRules) {
    return { ok: false, reason: "dnr-unavailable" };
  }

  const extDomain = chrome.runtime?.id;
  if (!extDomain) {
    return { ok: false, reason: "no-extension-id" };
  }

  const rules = [
    {
      id: DNR_RULE_PORTAL_ID,
      priority: 1,
      action: {
        type: "modifyHeaders",
        responseHeaders: [
          { header: "x-frame-options", operation: "remove" },
          { header: "frame-options", operation: "remove" },
        ],
      },
      condition: {
        requestDomains: ["www.tre-ce.jus.br", "tre-ce.jus.br"],
        initiatorDomains: [extDomain, "www.tre-ce.jus.br", "tre-ce.jus.br"],
        resourceTypes: ["sub_frame"],
      },
    },
  ];

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [DNR_RULE_PORTAL_ID, DNR_RULE_FILES_ID],
      addRules: rules,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "Falha ao registrar regras DNR." };
  }
}

function setupContextMenus() {
  if (!chrome.contextMenus?.create) return;
  try {
    chrome.contextMenus.removeAll(() => {
      const title =
        (chrome.i18n && chrome.i18n.getMessage("ctxOpenSidePanel")) ||
        "Abrir Legislação Compilada no painel lateral";
      chrome.contextMenus.create(
        {
          id: CONTEXT_MENU_SIDEPANEL_ID,
          title,
          contexts: ["action"],
        },
        () => {
          void chrome.runtime.lastError;
        }
      );
    });
  } catch {
    // ignora
  }
}

async function saveSidePanelTarget(rawUrl, rawTitle = "") {
  const url = isAllowedLegislacaoUrl(rawUrl) ? rawUrl : LEGISLACAO_COMPILADA_HOME_URL;
  const target = {
    url,
    title: sanitizeText(rawTitle),
    ts: Date.now(),
  };

  try {
    if (chrome.storage?.session) {
      await chrome.storage.session.set({ [SIDEPANEL_TARGET_KEY]: target });
    }
  } catch {
    // ignora
  }

  try {
    chrome.runtime.sendMessage({ type: "SIDEPANEL_NAVIGATE", ...target }, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // painel lateral pode ainda não estar aberto
  }

  return target;
}

async function getSidePanelTarget() {
  try {
    if (chrome.storage?.session) {
      const data = await chrome.storage.session.get(SIDEPANEL_TARGET_KEY);
      const saved = data?.[SIDEPANEL_TARGET_KEY];
      if (saved && isAllowedLegislacaoUrl(saved.url)) {
        return saved;
      }
    }
  } catch {
    // ignora
  }
  return {
    url: LEGISLACAO_COMPILADA_HOME_URL,
    title: "Legislação Compilada do TRE-CE",
    ts: 0,
  };
}

async function openOrFocusSearchWindow(senderTab, { mode = "sei" } = {}) {
  const tabId = senderTab?.id;
  if (typeof tabId !== "number") return { ok: false, reason: "no-tab" };

  const params = new URLSearchParams({
    mode,
    tabId: String(tabId),
    ts: String(Date.now()),
  });
  const targetUrl = chrome.runtime.getURL(`src/popup.html?${params.toString()}`);

  const existingId = await getSavedWindowId();
  if (typeof existingId === "number") {
    try {
      const existingWin = await chrome.windows.get(existingId, { populate: true });
      const popupTab = existingWin?.tabs?.[0];
      if (popupTab && typeof popupTab.id === "number") {
        await chrome.tabs.update(popupTab.id, { url: targetUrl });
        await chrome.windows.update(existingId, { focused: true });
        return { ok: true, windowId: existingId, reused: true };
      }
    } catch {
      await setSavedWindowId(null);
    }
  }

  const createOpts = {
    url: targetUrl,
    type: "popup",
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    focused: true,
  };

  if (typeof senderTab.windowId === "number") {
    try {
      const parentWin = await chrome.windows.get(senderTab.windowId);
      if (typeof parentWin.left === "number" && typeof parentWin.width === "number") {
        createOpts.left = Math.max(0, Math.round(parentWin.left + parentWin.width - POPUP_WIDTH - 24));
      }
      if (typeof parentWin.top === "number") {
        createOpts.top = Math.max(0, Math.round(parentWin.top + 60));
      }
    } catch {
      // usa posição padrão do SO
    }
  }

  const created = await chrome.windows.create(createOpts);
  if (created && typeof created.id === "number") {
    await setSavedWindowId(created.id);
    return { ok: true, windowId: created.id, reused: false };
  }
  return { ok: false, reason: "window-create-failed" };
}

async function openSearchWindowForBrowserWindow(preferredWindowId) {
  let activeTab = null;
  try {
    if (typeof preferredWindowId === "number") {
      const tabs = await chrome.tabs.query({ active: true, windowId: preferredWindowId });
      activeTab = tabs?.[0] || null;
    }
    if (!activeTab) {
      const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      activeTab = tabs?.[0] || null;
    }
  } catch {
    activeTab = null;
  }

  if (activeTab && typeof activeTab.id === "number") {
    return openOrFocusSearchWindow(activeTab, { mode: "panel" });
  }

  const targetUrl = chrome.runtime.getURL(`src/popup.html?mode=panel&ts=${Date.now()}`);
  const created = await chrome.windows.create({
    url: targetUrl,
    type: "popup",
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    focused: true,
  });
  if (created && typeof created.id === "number") {
    await setSavedWindowId(created.id);
    return { ok: true, windowId: created.id, reused: false };
  }
  return { ok: false, reason: "window-create-failed" };
}

chrome.runtime.onInstalled.addListener(() => {
  ensureSidePanelHeaderRules();
  setupContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  ensureSidePanelHeaderRules();
  setupContextMenus();
});

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_SIDEPANEL_ID) return;
    ensureSidePanelHeaderRules();
    if (chrome.sidePanel?.open && typeof tab?.windowId === "number") {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    }
  });
}

if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener((command, tab) => {
    if (command !== "open-legislacao-panel") return;
    ensureSidePanelHeaderRules();
    if (!chrome.sidePanel?.open) return;
    if (typeof tab?.windowId === "number") {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {
        chrome.windows
          ?.getLastFocused?.({ windowTypes: ["normal"] })
          .then((win) => {
            if (typeof win?.id === "number") {
              chrome.sidePanel.open({ windowId: win.id }).catch(() => {});
            }
          })
          .catch(() => {});
      });
      return;
    }
    chrome.windows
      ?.getLastFocused?.({ windowTypes: ["normal"] })
      .then((win) => {
        if (typeof win?.id === "number") {
          chrome.sidePanel.open({ windowId: win.id }).catch(() => {});
        }
      })
      .catch(() => {});
  });
}

chrome.windows.onRemoved.addListener(async (closedId) => {
  const saved = await getSavedWindowId();
  if (saved === closedId) {
    await setSavedWindowId(null);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "OPEN_SEARCH_WINDOW") {
    openOrFocusSearchWindow(sender.tab)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Erro ao abrir busca." }));
    return true;
  }

  if (message.type === "OPEN_SEARCH_WINDOW_FROM_SIDEPANEL") {
    openSearchWindowForBrowserWindow(message.windowId)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Erro ao abrir busca." }));
    return true;
  }

  if (message.type === "FOCUS_TAB" && typeof message.tabId === "number") {
    chrome.tabs
      .get(message.tabId)
      .then((tab) => {
        if (tab && typeof tab.windowId === "number") {
          return chrome.windows.update(tab.windowId, { focused: true });
        }
        return null;
      })
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === "ENSURE_SIDEPANEL_RULES") {
    ensureSidePanelHeaderRules()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Erro DNR." }));
    return true;
  }

  if (message.type === "SIDEPANEL_SET_TARGET") {
    ensureSidePanelHeaderRules()
      .then(() => saveSidePanelTarget(message.url, message.title))
      .then((target) => sendResponse({ ok: true, target }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Erro ao definir URL." }));
    return true;
  }

  if (message.type === "SIDEPANEL_GET_TARGET") {
    getSidePanelTarget()
      .then((target) => sendResponse({ ok: true, target }))
      .catch(() => sendResponse({ ok: false, target: { url: LEGISLACAO_COMPILADA_HOME_URL, title: "" } }));
    return true;
  }

  return false;
});
