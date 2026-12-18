/**
 * Integração visual e de atalho no editor do SEI (*.tre-ce.jus.br):
 * - Injeta botão compacto exibindo apenas o ícone da coruja (#009aab, fundo transparente)
 *   com tooltip "Legislação Compilada do TRE-CE (Alt+Shift+L)".
 * - Insere no início da barra de ferramentas visível (evitando ocultação pelo overflow do CKEditor 5)
 *   e mantém observação contínua para reinjetar caso o SEI 5 reconstrua a toolbar.
 * - Preserva a seleção e o foco do editor usando `mousedown -> preventDefault()`.
 * - Ativa o atalho Alt+Shift+L em fase de captura em `window` (antes do CKEditor 5).
 */
(() => {
  if (window.__TRE_CE_TOOLBAR_INITIALIZED__) return;

  const host = String(window.location?.hostname || "").toLowerCase();
  if (host === "adm.justicaeleitoral.jus.br" || host.endsWith(".adm.justicaeleitoral.jus.br")) {
    return;
  }

  window.__TRE_CE_TOOLBAR_INITIALIZED__ = true;

  const BUTTON_ID = "tre-ce-legislacao-toolbar-btn";
  const SEP_ID = "tre-ce-legislacao-toolbar-sep";
  const STYLE_ID = "tre-ce-legislacao-toolbar-style";
  const BUTTON_TITLE = "Legislação Compilada do TRE-CE";

  const href = String(window.location?.href || "").toLowerCase();
  const isEditorUrl =
    href.includes("editor_montar") ||
    href.includes("documento_editar") ||
    href.includes("acao=editor_");

  function hasSeiEditorDom() {
    return Boolean(
      document.querySelector(
        ".ck-toolbar__items, .ck-toolbar, .ck-editor__editable, .cke_toolbox, .cke_editable, #frmEditor"
      )
    );
  }

  function isSeiContext() {
    return (
      href.includes("/sei/") ||
      isEditorUrl ||
      href === "about:blank" ||
      hasSeiEditorDom()
    );
  }

  function triggerOpenSearch() {
    try {
      chrome.runtime.sendMessage({ type: "OPEN_SEARCH_WINDOW" });
    } catch {
      // ignora se a extensão tiver sido recarregada
    }
  }

  window.addEventListener(
    "keydown",
    (event) => {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;
      const isKeyL =
        event.code === "KeyL" ||
        String(event.key || "").toLowerCase() === "l" ||
        event.keyCode === 76;
      if (!isKeyL) return;
      if (!isSeiContext()) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      triggerOpenSearch();
    },
    true
  );

  if (!isSeiContext()) return;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${BUTTON_ID} {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 28px !important;
        min-width: 28px !important;
        height: 28px !important;
        padding: 3px !important;
        margin: 0 2px !important;
        border: 1px solid transparent !important;
        border-radius: 4px !important;
        background: transparent !important;
        cursor: pointer !important;
        vertical-align: middle !important;
        flex-shrink: 0 !important;
        transition: background-color 0.15s ease, border-color 0.15s ease !important;
      }
      #${BUTTON_ID}:hover {
        background: rgba(0, 154, 171, 0.12) !important;
        border-color: rgba(0, 154, 171, 0.35) !important;
      }
      #${BUTTON_ID} img {
        width: 20px !important;
        height: 20px !important;
        display: block !important;
        pointer-events: none !important;
        object-fit: contain !important;
      }
      #${BUTTON_ID}.is-floating {
        position: fixed !important;
        top: 8px !important;
        right: 12px !important;
        z-index: 2147483000 !important;
        width: 34px !important;
        height: 34px !important;
        background: #ffffff !important;
        border: 1px solid #009aab !important;
        border-radius: 6px !important;
        box-shadow: 0 2px 8px rgba(0, 154, 171, 0.25) !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function createIconButton({ floating = false, ckClass = false } = {}) {
    const btn = document.createElement("button");
    btn.id = BUTTON_ID;
    btn.type = "button";
    btn.title = `${BUTTON_TITLE} (Alt+Shift+L)`;
    btn.setAttribute("aria-label", BUTTON_TITLE);
    btn.setAttribute("data-cke-tooltip-text", BUTTON_TITLE);

    if (ckClass) {
      btn.className = "ck ck-button ck-off";
    }
    if (floating) {
      btn.classList.add("is-floating");
    }

    const img = document.createElement("img");
    img.src = chrome.runtime.getURL("icons/icon32.png");
    img.alt = BUTTON_TITLE;
    img.width = 20;
    img.height = 20;

    btn.appendChild(img);

    btn.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      triggerOpenSearch();
    });

    return btn;
  }

  function isElementVisible(el) {
    if (!el || !document.contains(el)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findVisibleToolbar(selector) {
    const all = Array.from(document.querySelectorAll(selector));
    return all.find(isElementVisible) || all[0] || null;
  }

  function tryInjectButton() {
    const existing = document.getElementById(BUTTON_ID);
    if (existing && isElementVisible(existing)) return true;
    if (existing) {
      existing.remove();
      const oldSep = document.getElementById(SEP_ID);
      if (oldSep) oldSep.remove();
    }

    const ck5Items = findVisibleToolbar(".ck-toolbar__items");
    if (ck5Items) {
      ensureStyles();
      const btn = createIconButton({ ckClass: true });
      const sep = document.createElement("span");
      sep.id = SEP_ID;
      sep.className = "ck ck-toolbar__separator";

      if (ck5Items.firstChild) {
        ck5Items.insertBefore(sep, ck5Items.firstChild);
        ck5Items.insertBefore(btn, sep);
      } else {
        ck5Items.appendChild(btn);
      }
      return true;
    }

    const ck5Bar = findVisibleToolbar(".ck-toolbar");
    if (ck5Bar) {
      ensureStyles();
      const btn = createIconButton({ ckClass: true });
      ck5Bar.insertBefore(btn, ck5Bar.firstChild || null);
      return true;
    }

    const ck4Toolbox = findVisibleToolbar(".cke_toolbox");
    if (ck4Toolbox) {
      ensureStyles();
      const group = document.createElement("span");
      group.className = "cke_toolbar";
      group.setAttribute("role", "toolbar");
      group.appendChild(createIconButton());
      ck4Toolbox.insertBefore(group, ck4Toolbox.firstChild || null);
      return true;
    }

    if (isEditorUrl) {
      const seiCmdBar = findVisibleToolbar(
        "#divBarraComandosSuperior, #divComandos, .infraBarraComandos"
      );
      if (seiCmdBar) {
        ensureStyles();
        seiCmdBar.insertBefore(createIconButton(), seiCmdBar.firstChild || null);
        return true;
      }
    }

    return false;
  }

  tryInjectButton();

  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      tryInjectButton();
    }, 250);
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (isEditorUrl && window === window.top) {
    setTimeout(() => {
      const existing = document.getElementById(BUTTON_ID);
      if ((!existing || !isElementVisible(existing)) && document.body) {
        if (existing) existing.remove();
        ensureStyles();
        document.body.appendChild(createIconButton({ floating: true }));
      }
    }, 2200);
  }
})();
