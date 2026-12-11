/**
 * Service Worker MV3 leve.
 * Responsável apenas por abrir/focar a janela de busca quando acionada a partir do botão
 * injetado na barra do editor do SEI (ou atalho Alt+Shift+L na janela popup do SEI)
 * e devolver o foco ao editor após a inserção.
 */

const POPUP_WIDTH = 416;
const POPUP_HEIGHT = 590;
const SEARCH_WIN_KEY = "tre_ce_search_window_id";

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

async function openOrFocusSearchWindow(senderTab) {
  const tabId = senderTab?.id;
  if (typeof tabId !== "number") return { ok: false, reason: "no-tab" };

  const params = new URLSearchParams({
    mode: "sei",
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

  return false;
});
