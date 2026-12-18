/**
 * Captura de seleção e inserção resiliente de links na aba alvo (Manifest V3).
 *
 * Suporte validado:
 * - SEI 5 (CKEditor 5 Multi-Root) e SEI 4 (CKEditor 4)
 * - Microsoft 365 Copilot (copilot.cloud.microsoft — Chat Lexical & Copilot Pages / Shadow DOM)
 * - Google Docs e Microsoft Word Online (Microsoft 365)
 * - Editores padrão: textarea, input e contenteditable
 *
 * Bloqueio explícito:
 * - Inserção desativada em `https://adm.justicaeleitoral.jus.br/*` (CMS administrativo da JE).
 */

import { isInsertionBlockedUrl, sanitizeHttpsUrl, sanitizeText } from "./utils.js";

export function injectedReadSelection() {
  function isBlockedContext() {
    const blocked = "adm.justicaeleitoral.jus.br";
    const host = String(window.location?.hostname || "").toLowerCase();
    if (host === blocked || host.endsWith(`.${blocked}`)) return true;
    try {
      const ancestors = window.location?.ancestorOrigins;
      if (ancestors && ancestors.length > 0) {
        for (let i = 0; i < ancestors.length; i += 1) {
          const originHost = new URL(ancestors[i]).hostname.toLowerCase();
          if (originHost === blocked || originHost.endsWith(`.${blocked}`)) return true;
        }
      }
    } catch {
      // ignora
    }
    return false;
  }

  if (isBlockedContext()) {
    return { text: "", source: "blocked-domain", priority: 0 };
  }

  function cleanSelected(raw) {
    if (!raw) return "";
    return String(raw).replace(/\s+/g, " ").trim();
  }

  function getDeepActiveElement(rootDoc) {
    let cur = rootDoc ? rootDoc.activeElement : null;
    let depth = 0;
    while (cur && cur.shadowRoot && cur.shadowRoot.activeElement && depth < 8) {
      cur = cur.shadowRoot.activeElement;
      depth += 1;
    }
    return cur;
  }

  function extractPlainFromHtml(html) {
    try {
      const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
      return cleanSelected(parsed.body ? parsed.body.textContent : "");
    } catch {
      return "";
    }
  }

  function captureViaNonDestructiveCopy(targetDoc, targetWin) {
    if (!targetDoc || !targetWin) return "";
    let capturedPlain = "";
    let capturedHtml = "";

    const recordData = (format, data) => {
      const fmt = String(format || "").toLowerCase();
      if (fmt === "text/plain" && data && !capturedPlain) {
        capturedPlain = String(data);
      } else if (fmt === "text/html" && data && !capturedHtml) {
        capturedHtml = String(data);
      }
    };

    try {
      if (typeof targetWin.ClipboardEvent === "function" && typeof targetWin.DataTransfer === "function") {
        const dt = new targetWin.DataTransfer();
        const origDtSet = dt.setData.bind(dt);
        dt.setData = function (format, data) {
          recordData(format, data);
          try {
            return origDtSet(format, data);
          } catch {
            return undefined;
          }
        };

        const deepActive = getDeepActiveElement(targetDoc);
        const dispatchTargets = [
          deepActive,
          targetDoc.activeElement,
          targetDoc.querySelector?.("#m365-chat-editor-target-element"),
          targetDoc.querySelector?.("[data-lexical-editor='true']"),
          targetDoc.querySelector?.("[contenteditable='true']"),
          targetDoc.body,
          targetDoc,
        ].filter(Boolean);

        const seen = new Set();
        for (const el of dispatchTargets) {
          if (seen.has(el)) continue;
          seen.add(el);
          const copyEvt = new targetWin.ClipboardEvent("copy", {
            clipboardData: dt,
            bubbles: true,
            cancelable: true,
            composed: true,
          });
          el.dispatchEvent(copyEvt);
          if (!capturedPlain) {
            try {
              const p = dt.getData("text/plain");
              if (p) capturedPlain = p;
            } catch {
              // ignora
            }
          }
          if (capturedPlain || capturedHtml) break;
        }
      }
    } catch {
      // segue para Tentativa 2
    }

    if (capturedPlain || capturedHtml) {
      return cleanSelected(capturedPlain || extractPlainFromHtml(capturedHtml));
    }

    const DtProto = targetWin.DataTransfer && targetWin.DataTransfer.prototype;
    const origSetData = DtProto ? DtProto.setData : null;
    const bodyBeforeText = targetDoc.body ? targetDoc.body.textContent : "";

    const onCopyBubble = (evt) => {
      if (capturedPlain || capturedHtml) {
        evt.preventDefault();
      }
    };

    try {
      if (origSetData) {
        DtProto.setData = function (format, data) {
          recordData(format, data);
          return undefined;
        };
      }

      targetDoc.addEventListener("copy", onCopyBubble, false);
      try {
        targetDoc.execCommand("copy");
      } catch {
        // ignora
      }

      if (!capturedPlain && !capturedHtml && targetDoc.body) {
        const bodyAfterText = targetDoc.body.textContent || "";
        if (bodyAfterText && bodyAfterText !== bodyBeforeText) {
          capturedPlain = bodyAfterText;
        }
      }
    } finally {
      targetDoc.removeEventListener("copy", onCopyBubble, false);
      if (origSetData && DtProto) {
        DtProto.setData = origSetData;
      }
    }

    return cleanSelected(capturedPlain || extractPlainFromHtml(capturedHtml));
  }

  function isCk5Instance(obj) {
    return Boolean(
      obj &&
        typeof obj === "object" &&
        obj.model &&
        obj.model.document &&
        obj.model.document.selection &&
        typeof obj.model.insertContent === "function"
    );
  }

  function readCk5SelectionText(editor) {
    try {
      const sel = editor.model.document.selection;
      if (!sel || sel.isCollapsed) return "";
      const range = sel.getFirstRange();
      if (!range) return "";
      let text = "";
      for (const item of range.getItems()) {
        if (item && typeof item.is === "function" && (item.is("$text") || item.is("$textProxy"))) {
          text += item.data || "";
        }
      }
      return cleanSelected(text);
    } catch {
      return "";
    }
  }

  function findCk5Instances() {
    const found = [];
    const seen = new Set();
    const pushIfNew = (ed) => {
      if (isCk5Instance(ed) && !seen.has(ed)) {
        seen.add(ed);
        found.push(ed);
      }
    };
    try {
      for (const el of document.querySelectorAll(".ck-editor__editable")) {
        if (el.ckeditorInstance) pushIfNew(el.ckeditorInstance);
      }
      const dll = window.inicializadorDll;
      if (dll && typeof dll === "object") {
        pushIfNew(dll);
        pushIfNew(dll.editor);
        pushIfNew(dll.instancia);
        if (dll.editores && typeof dll.editores === "object") {
          for (const v of Object.values(dll.editores)) pushIfNew(v);
        }
      }
      for (const c of [window.editor, window.seiEditor, window.ckEditor, window.objEditor]) {
        pushIfNew(c);
        if (c && typeof c === "object" && c.editor) pushIfNew(c.editor);
      }
    } catch {
      // ignora
    }
    return found;
  }

  try {
    if (
      window.__TRE_CE_LINKER_BRIDGE__ &&
      typeof window.__TRE_CE_LINKER_BRIDGE__.readSelection === "function"
    ) {
      const bridged = window.__TRE_CE_LINKER_BRIDGE__.readSelection();
      if (bridged && bridged.text) return bridged;
    }
  } catch {
    // ignora
  }

  for (const ed of findCk5Instances()) {
    const txt = readCk5SelectionText(ed);
    if (txt) return { text: txt, source: "ckeditor5", priority: 100 };
  }

  try {
    if (window.CKEDITOR && window.CKEDITOR.instances) {
      const list = [];
      if (window.CKEDITOR.currentInstance) list.push(window.CKEDITOR.currentInstance);
      for (const inst of Object.values(window.CKEDITOR.instances)) {
        if (inst && !list.includes(inst)) list.push(inst);
      }
      for (const inst of list) {
        const sel = inst.getSelection && inst.getSelection();
        const txt = cleanSelected(sel && sel.getSelectedText ? sel.getSelectedText() : "");
        if (txt) return { text: txt, source: "ckeditor4", priority: 95 };
      }
    }
  } catch {
    // ignora
  }

  try {
    const active = getDeepActiveElement(document);
    if (
      active &&
      (active.tagName === "TEXTAREA" || active.tagName === "INPUT") &&
      typeof active.selectionStart === "number" &&
      typeof active.selectionEnd === "number" &&
      active.selectionEnd > active.selectionStart
    ) {
      const txt = cleanSelected(active.value.slice(active.selectionStart, active.selectionEnd));
      if (txt) return { text: txt, source: "input", priority: 90 };
    }
  } catch {
    // ignora
  }

  try {
    const sel = window.getSelection ? window.getSelection() : null;
    const txt = cleanSelected(sel ? sel.toString() : "");
    if (txt) return { text: txt, source: "dom-selection", priority: 80 };
  } catch {
    // ignora
  }

  const host = String(window.location?.hostname || "").toLowerCase();
  if (host === "docs.google.com") {
    try {
      const targetIframe = document.querySelector(".docs-texteventtarget-iframe");
      if (targetIframe && targetIframe.contentDocument && targetIframe.contentWindow) {
        const gText = captureViaNonDestructiveCopy(
          targetIframe.contentDocument,
          targetIframe.contentWindow
        );
        if (gText) return { text: gText, source: "google-docs", priority: 92 };
      }
      const gFallback = captureViaNonDestructiveCopy(document, window);
      if (gFallback) return { text: gFallback, source: "google-docs-doc", priority: 88 };
    } catch {
      // ignora
    }
  }

  if (
    host.endsWith(".officeapps.live.com") ||
    host.endsWith(".office.com") ||
    host.endsWith(".sharepoint.com") ||
    host.endsWith(".cloud.microsoft") ||
    Boolean(document.querySelector("#WACViewPanel, .EditingSurface, .OutlineElement"))
  ) {
    try {
      const wText = captureViaNonDestructiveCopy(document, window);
      if (wText) return { text: wText, source: "word-online", priority: 92 };
    } catch {
      // ignora
    }
  }

  return { text: "", source: "none", priority: 0 };
}

export function injectedProbeEditor() {
  function isBlockedContext() {
    const blocked = "adm.justicaeleitoral.jus.br";
    const host = String(window.location?.hostname || "").toLowerCase();
    if (host === blocked || host.endsWith(`.${blocked}`)) return true;
    try {
      const ancestors = window.location?.ancestorOrigins;
      if (ancestors && ancestors.length > 0) {
        for (let i = 0; i < ancestors.length; i += 1) {
          const originHost = new URL(ancestors[i]).hostname.toLowerCase();
          if (originHost === blocked || originHost.endsWith(`.${blocked}`)) return true;
        }
      }
    } catch {
      // ignora
    }
    return false;
  }

  if (isBlockedContext()) {
    return { score: 0, kind: "blocked-domain", blocked: true };
  }

  function getDeepActiveElement(rootDoc) {
    let cur = rootDoc ? rootDoc.activeElement : null;
    let depth = 0;
    while (cur && cur.shadowRoot && cur.shadowRoot.activeElement && depth < 8) {
      cur = cur.shadowRoot.activeElement;
      depth += 1;
    }
    return cur;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    try {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    } catch {
      return true;
    }
  }

  function querySelectorDeep(root, selector, maxDepth = 4) {
    if (!root || maxDepth < 0) return null;
    try {
      const direct = root.querySelector(selector);
      if (direct && isElementVisible(direct)) return direct;
    } catch {
      // ignora
    }
    if (maxDepth === 0) return null;
    try {
      const all = root.querySelectorAll("*");
      for (let i = 0; i < all.length && i < 600; i += 1) {
        const sr = all[i].shadowRoot;
        if (sr) {
          const found = querySelectorDeep(sr, selector, maxDepth - 1);
          if (found) return found;
        }
      }
    } catch {
      // ignora
    }
    return null;
  }

  try {
    if (
      window.__TRE_CE_LINKER_BRIDGE__ &&
      typeof window.__TRE_CE_LINKER_BRIDGE__.probe === "function"
    ) {
      const bridged = window.__TRE_CE_LINKER_BRIDGE__.probe();
      if (bridged && bridged.score > 0) return bridged;
    }
  } catch {
    // ignora
  }

  function isCk5Instance(obj) {
    return Boolean(
      obj &&
        typeof obj === "object" &&
        obj.model &&
        obj.model.document &&
        obj.model.document.selection &&
        typeof obj.model.insertContent === "function"
    );
  }

  const ck5Editables = Array.from(document.querySelectorAll(".ck-editor__editable"));
  for (const el of ck5Editables) {
    if (el.ckeditorInstance && isCk5Instance(el.ckeditorInstance)) {
      const sel = el.ckeditorInstance.model.document.selection;
      if (sel && !sel.isCollapsed) return { score: 100, kind: "ckeditor5-selection" };
      if (el.classList.contains("ck-focused")) return { score: 98, kind: "ckeditor5-focused" };
      return { score: 82, kind: "ckeditor5-instance" };
    }
  }

  const host = String(window.location?.hostname || "").toLowerCase();
  if (host === "docs.google.com" && document.querySelector(".docs-texteventtarget-iframe")) {
    return { score: 91, kind: "google-docs" };
  }

  if (
    host.endsWith(".officeapps.live.com") ||
    Boolean(document.querySelector("#WACViewPanel, .EditingSurface, .OutlineElement"))
  ) {
    return { score: 91, kind: "word-online" };
  }

  const active = getDeepActiveElement(document);
  const isCopilotHost =
    host === "copilot.cloud.microsoft" ||
    host.endsWith(".copilot.cloud.microsoft") ||
    host.endsWith(".cloud.microsoft");

  const lexicalEl =
    (active &&
    active.isContentEditable &&
    (active.id === "m365-chat-editor-target-element" ||
      active.getAttribute?.("data-lexical-editor") === "true" ||
      active.closest?.("[data-lexical-editor='true'], #m365-chat-editor-target-element"))
      ? active.closest?.("[data-lexical-editor='true'], #m365-chat-editor-target-element") || active
      : null) ||
    querySelectorDeep(
      document,
      "#m365-chat-editor-target-element, [data-lexical-editor='true'][contenteditable='true']"
    );

  if (lexicalEl) {
    const isFocused = Boolean(active && (active === lexicalEl || lexicalEl.contains(active)));
    return { score: isFocused ? 94 : 89, kind: isCopilotHost ? "copilot-lexical" : "lexical-editor" };
  }

  if (isCopilotHost) {
    const copilotBox =
      (active && active.isContentEditable ? active : null) ||
      querySelectorDeep(
        document,
        "[role='textbox'][contenteditable='true'], .ProseMirror[contenteditable='true'], [contenteditable='true'], textarea:not([readonly]):not([disabled])"
      );
    if (copilotBox) {
      const isFocused = Boolean(active && (active === copilotBox || copilotBox.contains(active)));
      return { score: isFocused ? 93 : 87, kind: "copilot-editor" };
    }
  }

  if (document.querySelector(".ck-editor__editable.ck-focused")) {
    return { score: 92, kind: "ck5-dom-focused" };
  }

  try {
    if (window.CKEDITOR && window.CKEDITOR.instances) {
      const instances = Object.values(window.CKEDITOR.instances).filter(Boolean);
      if (instances.length > 0) {
        if (window.CKEDITOR.currentInstance) return { score: 96, kind: "ckeditor4-current" };
        for (const inst of instances) {
          if (inst.focusManager && inst.focusManager.hasFocus) {
            return { score: 95, kind: "ckeditor4-focused" };
          }
        }
        return { score: 80, kind: "ckeditor4-instance" };
      }
    }
  } catch {
    // ignora
  }

  if (active) {
    if (active.tagName === "TEXTAREA" && !active.readOnly && !active.disabled) {
      return { score: 88, kind: "textarea" };
    }
    if (active.tagName === "INPUT" && !active.readOnly && !active.disabled) {
      const allowed = ["text", "search", "url", "email", "tel", ""];
      if (allowed.includes((active.type || "").toLowerCase())) {
        return { score: 88, kind: "input" };
      }
    }
    if (active.isContentEditable) {
      return { score: 86, kind: "contenteditable" };
    }
  }

  try {
    const sel = window.getSelection ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      let node = sel.getRangeAt(0).commonAncestorContainer;
      if (node && node.nodeType !== 1) node = node.parentElement;
      while (node && node.nodeType === 1) {
        if (node.isContentEditable) {
          return { score: sel.isCollapsed ? 78 : 90, kind: "selection-contenteditable" };
        }
        node = node.parentElement;
      }
    }
  } catch {
    // ignora
  }

  if (document.body && (document.designMode === "on" || document.body.isContentEditable)) {
    return { score: 74, kind: "editable-body" };
  }

  if (document.querySelector(".ck-editor__editable[contenteditable='true']")) {
    return { score: 70, kind: "ck5-dom-present" };
  }

  return { score: 0, kind: "none" };
}

export function injectedInsertLink(safeLabel, safeUrl) {
  function isBlockedContext() {
    const blocked = "adm.justicaeleitoral.jus.br";
    const host = String(window.location?.hostname || "").toLowerCase();
    if (host === blocked || host.endsWith(`.${blocked}`)) return true;
    try {
      const ancestors = window.location?.ancestorOrigins;
      if (ancestors && ancestors.length > 0) {
        for (let i = 0; i < ancestors.length; i += 1) {
          const originHost = new URL(ancestors[i]).hostname.toLowerCase();
          if (originHost === blocked || originHost.endsWith(`.${blocked}`)) return true;
        }
      }
    } catch {
      // ignora
    }
    return false;
  }

  if (isBlockedContext()) {
    return { inserted: false, blocked: true, reason: "blocked-domain" };
  }

  try {
    const parsed = new URL(safeUrl);
    if (parsed.protocol !== "https:") {
      return { inserted: false, reason: "invalid-url" };
    }
  } catch {
    return { inserted: false, reason: "invalid-url" };
  }

  function getDeepActiveElement(rootDoc) {
    let cur = rootDoc ? rootDoc.activeElement : null;
    let depth = 0;
    while (cur && cur.shadowRoot && cur.shadowRoot.activeElement && depth < 8) {
      cur = cur.shadowRoot.activeElement;
      depth += 1;
    }
    return cur;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    try {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    } catch {
      return true;
    }
  }

  function querySelectorDeep(root, selector, maxDepth = 4) {
    if (!root || maxDepth < 0) return null;
    try {
      const direct = root.querySelector(selector);
      if (direct && isElementVisible(direct)) return direct;
    } catch {
      // ignora
    }
    if (maxDepth === 0) return null;
    try {
      const all = root.querySelectorAll("*");
      for (let i = 0; i < all.length && i < 600; i += 1) {
        const sr = all[i].shadowRoot;
        if (sr) {
          const found = querySelectorDeep(sr, selector, maxDepth - 1);
          if (found) return found;
        }
      }
    } catch {
      // ignora
    }
    return null;
  }

  try {
    if (
      window.__TRE_CE_LINKER_BRIDGE__ &&
      typeof window.__TRE_CE_LINKER_BRIDGE__.insertLink === "function"
    ) {
      const bridged = window.__TRE_CE_LINKER_BRIDGE__.insertLink(safeLabel, safeUrl);
      if (bridged && bridged.inserted) return bridged;
    }
  } catch {
    // continua para caminhos genéricos
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isCk5Instance(obj) {
    return Boolean(
      obj &&
        typeof obj === "object" &&
        obj.model &&
        obj.model.document &&
        obj.model.document.selection &&
        typeof obj.model.insertContent === "function"
    );
  }

  function findDeepestCaretContainer(el) {
    let cur = el;
    let guard = 0;
    while (cur && cur.lastChild && guard < 10) {
      const last = cur.lastChild;
      if (last.nodeType === 3) return last;
      if (last.nodeType === 1 && last.tagName !== "BR") {
        cur = last;
        guard += 1;
      } else {
        break;
      }
    }
    return cur;
  }

  function ensureSelectionInside(el) {
    try {
      if (typeof el.focus === "function") el.focus();
      const rootNode = typeof el.getRootNode === "function" ? el.getRootNode() : document;
      const sel =
        rootNode && typeof rootNode.getSelection === "function"
          ? rootNode.getSelection()
          : window.getSelection
            ? window.getSelection()
            : null;
      if (!sel) return;
      if (sel.rangeCount > 0) {
        const r = sel.getRangeAt(0);
        if (el.contains(r.commonAncestorContainer)) return;
      }
      const targetNode = findDeepestCaretContainer(el);
      const range = document.createRange();
      if (targetNode.nodeType === 3) {
        range.setStart(targetNode, targetNode.textContent.length);
        range.collapse(true);
      } else {
        range.selectNodeContents(targetNode);
        range.collapse(false);
      }
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {
      // ignora
    }
  }

  function insertIntoManagedEditor(targetEl, targetName) {
    if (!targetEl) return { inserted: false, reason: "no-managed-target" };

    ensureSelectionInside(targetEl);

    const html = `<a href="${escHtml(safeUrl)}">${escHtml(safeLabel)}</a>`;
    const plain = `${safeLabel} (${safeUrl})`;
    const isLexical =
      targetEl.id === "m365-chat-editor-target-element" ||
      targetEl.getAttribute?.("data-lexical-editor") === "true" ||
      Boolean(targetEl.closest?.("[data-lexical-editor='true'], #m365-chat-editor-target-element"));

    const beforeText = targetEl.textContent || "";
    const beforeLinks = targetEl.querySelectorAll("a[href]").length;

    const didMutate = () => {
      const afterText = targetEl.textContent || "";
      const afterLinks = targetEl.querySelectorAll("a[href]").length;
      return (
        afterLinks > beforeLinks ||
        (afterText !== beforeText &&
          (afterText.includes(safeLabel) || afterText.includes(safeUrl)))
      );
    };

    // Estratégia 1: ClipboardEvent("paste") sintético (Lexical, Copilot Pages/Loop, ProseMirror)
    if (typeof ClipboardEvent === "function" && typeof DataTransfer === "function") {
      try {
        const dt = new DataTransfer();
        dt.setData("text/html", html);
        dt.setData("text/plain", plain);

        const pasteEvt = new ClipboardEvent("paste", {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        targetEl.dispatchEvent(pasteEvt);

        if (pasteEvt.defaultPrevented || didMutate()) {
          return { inserted: true, target: `${targetName}-paste` };
        }
      } catch {
        // segue para Estratégia 2
      }
    }

    // Estratégia 2: InputEvent("beforeinput") com inputType "insertFromPaste" (Slate/Loop/ProseMirror)
    if (typeof InputEvent === "function" && typeof DataTransfer === "function") {
      try {
        const dt = new DataTransfer();
        dt.setData("text/html", html);
        dt.setData("text/plain", plain);

        const beforeInputEvt = new InputEvent("beforeinput", {
          inputType: "insertFromPaste",
          data: plain,
          dataTransfer: dt,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        targetEl.dispatchEvent(beforeInputEvt);

        if (beforeInputEvt.defaultPrevented || didMutate()) {
          return { inserted: true, target: `${targetName}-beforeinput` };
        }
      } catch {
        // segue para Estratégia 3
      }
    }

    // Estratégia 3: execCommand nativo (dispara pipeline beforeinput/input reconciliado pelo Lexical/React)
    if (typeof document.execCommand === "function") {
      try {
        ensureSelectionInside(targetEl);
        if (!isLexical) {
          const okHtml = document.execCommand("insertHTML", false, html);
          if (okHtml && didMutate()) {
            return { inserted: true, target: `${targetName}-exec-html` };
          }
        }
        const okText = document.execCommand("insertText", false, plain);
        if (okText && didMutate()) {
          return { inserted: true, target: `${targetName}-exec-text` };
        }
      } catch {
        // ignora
      }
    }

    return { inserted: false, reason: `${targetName}-ignored` };
  }

  function isEditableInput(el) {
    if (!el) return false;
    if (el.tagName === "TEXTAREA") return !el.readOnly && !el.disabled;
    if (el.tagName === "INPUT") {
      const allowed = ["text", "search", "url", "email", "tel", ""];
      return allowed.includes((el.type || "").toLowerCase()) && !el.readOnly && !el.disabled;
    }
    return false;
  }

  function insertIntoTextInput(el) {
    const snippet = `${safeLabel} (${safeUrl})`;
    const start = typeof el.selectionStart === "number" ? el.selectionStart : el.value.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : el.value.length;
    const nextValue = `${el.value.slice(0, start)}${snippet}${el.value.slice(end)}`;

    // Usa setter nativo do protótipo para compatibilidade com React/Fluent controlados
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }

    const caret = start + snippet.length;
    if (typeof el.focus === "function") el.focus();
    if (typeof el.setSelectionRange === "function") el.setSelectionRange(caret, caret);
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    return { inserted: true, target: el.tagName.toLowerCase() };
  }

  try {
    const ck5Els = Array.from(document.querySelectorAll(".ck-editor__editable"));
    const focused = ck5Els.find((e) => e.classList.contains("ck-focused") && isCk5Instance(e.ckeditorInstance));
    const any = ck5Els.find((e) => isCk5Instance(e.ckeditorInstance));
    const ck5 = (focused || any)?.ckeditorInstance || null;

    if (ck5) {
      const hadSelection = !ck5.model.document.selection.isCollapsed;
      const supportsLinkAttr =
        ck5.model.schema &&
        typeof ck5.model.schema.checkAttribute === "function" &&
        ck5.model.schema.checkAttribute("$text", "linkHref");

      if (supportsLinkAttr) {
        ck5.model.change((writer) => {
          const linkText = writer.createText(safeLabel, { linkHref: safeUrl });
          const insertedRange = ck5.model.insertContent(linkText);
          if (!hadSelection && insertedRange && insertedRange.end) {
            ck5.model.insertContent(writer.createText(" "), insertedRange.end);
          }
        });
      } else if (ck5.data?.processor?.toView && ck5.data?.toModel) {
        const html = `<a href="${escHtml(safeUrl)}">${escHtml(safeLabel)}</a>${hadSelection ? "" : "&nbsp;"}`;
        ck5.model.insertContent(ck5.data.toModel(ck5.data.processor.toView(html)));
      }
      if (ck5.editing?.view?.focus) ck5.editing.view.focus();
      return { inserted: true, target: "ckeditor5" };
    }
  } catch {
    // segue
  }

  const host = String(window.location?.hostname || "").toLowerCase();
  if (host === "docs.google.com") {
    try {
      const iframe = document.querySelector(".docs-texteventtarget-iframe");
      const targetDoc = iframe?.contentDocument;
      const targetWin = iframe?.contentWindow;
      const target =
        targetDoc?.querySelector("[contenteditable='true']") ||
        targetDoc?.activeElement ||
        targetDoc?.body;

      if (target && targetWin && typeof targetWin.ClipboardEvent === "function" && typeof targetWin.DataTransfer === "function") {
        if (typeof iframe.focus === "function") iframe.focus();
        if (typeof target.focus === "function") target.focus();

        const html = `<a href="${escHtml(safeUrl)}">${escHtml(safeLabel)}</a>`;
        const dt = new targetWin.DataTransfer();
        dt.setData("text/html", html);
        dt.setData("text/plain", safeLabel);

        const pasteEvt = new targetWin.ClipboardEvent("paste", {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        target.dispatchEvent(pasteEvt);

        if (pasteEvt.defaultPrevented) {
          return { inserted: true, target: "google-docs" };
        }
      }
      return { inserted: false, reason: "google-docs-paste-ignored" };
    } catch {
      return { inserted: false, reason: "google-docs-error" };
    }
  }

  if (
    host.endsWith(".officeapps.live.com") ||
    Boolean(document.querySelector("#WACViewPanel, .EditingSurface, .OutlineElement"))
  ) {
    try {
      const target =
        (document.activeElement && document.activeElement.isContentEditable ? document.activeElement : null) ||
        document.querySelector(
          ".EditingSurface [contenteditable='true'], [contenteditable='true'].EditingSurface, #WACViewPanel [contenteditable='true'], [role='textbox'][contenteditable='true'], [contenteditable='true']"
        ) ||
        document.activeElement;

      if (target && typeof ClipboardEvent === "function" && typeof DataTransfer === "function") {
        if (typeof target.focus === "function") target.focus();
        const html = `<a href="${escHtml(safeUrl)}">${escHtml(safeLabel)}</a>`;
        const dt = new DataTransfer();
        dt.setData("text/html", html);
        dt.setData("text/plain", safeLabel);

        const beforeLinks = document.querySelectorAll("a[href]").length;
        const pasteEvt = new ClipboardEvent("paste", {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        target.dispatchEvent(pasteEvt);

        const afterLinks = document.querySelectorAll("a[href]").length;
        if (pasteEvt.defaultPrevented || afterLinks > beforeLinks) {
          return { inserted: true, target: "word-online" };
        }
      }
      return { inserted: false, reason: "word-online-paste-ignored" };
    } catch {
      return { inserted: false, reason: "word-online-error" };
    }
  }

  // Microsoft 365 Copilot (copilot.cloud.microsoft / *.cloud.microsoft) e editores Lexical/ProseMirror
  const active = getDeepActiveElement(document);
  const isCopilotHost =
    host === "copilot.cloud.microsoft" ||
    host.endsWith(".copilot.cloud.microsoft") ||
    host.endsWith(".cloud.microsoft");

  const lexicalTarget =
    (active &&
    active.isContentEditable &&
    (active.id === "m365-chat-editor-target-element" ||
      active.getAttribute?.("data-lexical-editor") === "true" ||
      active.closest?.("[data-lexical-editor='true'], #m365-chat-editor-target-element"))
      ? active.closest?.("[data-lexical-editor='true'], #m365-chat-editor-target-element") || active
      : null) ||
    querySelectorDeep(
      document,
      "#m365-chat-editor-target-element, [data-lexical-editor='true'][contenteditable='true']"
    );

  if (lexicalTarget) {
    const res = insertIntoManagedEditor(
      lexicalTarget,
      isCopilotHost ? "copilot-lexical" : "lexical"
    );
    if (res.inserted) return res;
  }

  if (isCopilotHost) {
    if (isEditableInput(active)) {
      return insertIntoTextInput(active);
    }

    const copilotEditable =
      (active && active.isContentEditable ? active : null) ||
      querySelectorDeep(
        document,
        "[role='textbox'][contenteditable='true'], .ProseMirror[contenteditable='true'], [contenteditable='true']"
      );

    if (copilotEditable) {
      const res = insertIntoManagedEditor(copilotEditable, "copilot");
      if (res.inserted) return res;
    }

    const copilotTextarea = querySelectorDeep(
      document,
      "textarea:not([readonly]):not([disabled])"
    );
    if (isEditableInput(copilotTextarea)) {
      return insertIntoTextInput(copilotTextarea);
    }

    return { inserted: false, reason: "copilot-editor-ignored" };
  }

  try {
    if (window.CKEDITOR && window.CKEDITOR.instances) {
      const instances = Object.values(window.CKEDITOR.instances).filter(Boolean);
      const target =
        window.CKEDITOR.currentInstance ||
        instances.find((i) => i.focusManager && i.focusManager.hasFocus) ||
        instances.find((i) => !i.readOnly) ||
        instances[0];

      if (target && !target.readOnly && typeof target.insertHtml === "function") {
        const sel = target.getSelection && target.getSelection();
        const hadSel = Boolean(sel && sel.getSelectedText && sel.getSelectedText().trim());
        const html = `<a href="${escHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(safeLabel)}</a>${hadSel ? "" : "&nbsp;"}`;
        if (typeof target.focus === "function") target.focus();
        target.insertHtml(html);
        return { inserted: true, target: "ckeditor4" };
      }
    }
  } catch {
    // segue
  }

  if (isEditableInput(active)) {
    return insertIntoTextInput(active);
  }

  function findEditableAncestor(node) {
    let cur = node && node.nodeType !== 1 ? node.parentElement : node;
    while (cur && cur.nodeType === 1) {
      if (cur.isContentEditable) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function insertIntoContentEditable(doc, rootEl) {
    try {
      const win = doc.defaultView;
      if (!win) return { inserted: false, reason: "no-window" };
      const anchor = doc.createElement("a");
      anchor.setAttribute("href", safeUrl);
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
      anchor.textContent = safeLabel;

      const selection = win.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        if (rootEl.contains(range.commonAncestorContainer)) {
          const hadSelection = !range.collapsed;
          range.deleteContents();
          const frag = doc.createDocumentFragment();
          frag.appendChild(anchor);
          let lastNode = anchor;
          if (!hadSelection) {
            const sp = doc.createTextNode(" ");
            frag.appendChild(sp);
            lastNode = sp;
          }
          range.insertNode(frag);
          const next = doc.createRange();
          next.setStartAfter(lastNode);
          next.collapse(true);
          selection.removeAllRanges();
          selection.addRange(next);
          rootEl.dispatchEvent(new Event("input", { bubbles: true }));
          return { inserted: true, target: "contenteditable" };
        }
      }

      rootEl.appendChild(anchor);
      rootEl.appendChild(doc.createTextNode(" "));
      rootEl.dispatchEvent(new Event("input", { bubbles: true }));
      return { inserted: true, target: "contenteditable-append" };
    } catch {
      return { inserted: false, reason: "contenteditable-blocked" };
    }
  }

  const sel = window.getSelection ? window.getSelection() : null;
  if (sel && sel.rangeCount > 0) {
    const editableFromSel = findEditableAncestor(sel.getRangeAt(0).commonAncestorContainer);
    if (editableFromSel && !editableFromSel.classList.contains("ck-editor__editable")) {
      return insertIntoContentEditable(document, editableFromSel);
    }
  }

  const editableFromActive = findEditableAncestor(active);
  if (editableFromActive && !editableFromActive.classList.contains("ck-editor__editable")) {
    return insertIntoContentEditable(document, editableFromActive);
  }

  if (document.body && (document.designMode === "on" || document.body.isContentEditable)) {
    return insertIntoContentEditable(document, document.body);
  }

  return { inserted: false, reason: "no-editable-focus" };
}

async function resolveTargetTab(explicitTabId) {
  if (typeof chrome === "undefined" || !chrome.tabs || !chrome.scripting) {
    return null;
  }

  if (typeof explicitTabId === "number" && Number.isFinite(explicitTabId)) {
    try {
      const tab = await chrome.tabs.get(explicitTabId);
      if (tab && typeof tab.id === "number") return tab;
    } catch {
      return null;
    }
  }

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs?.[0];
  if (!tab || typeof tab.id !== "number") return null;
  if (tab.url && /^(chrome|edge|about|chrome-extension|devtools):/i.test(tab.url)) {
    return null;
  }
  return tab;
}

export async function getActiveTabInsertionStatus(explicitTabId = null) {
  try {
    const tab = await resolveTargetTab(explicitTabId);
    if (!tab) {
      return { blocked: false, host: "", url: "", windowId: null };
    }
    const url = tab.url || "";
    const blocked = isInsertionBlockedUrl(url);
    let host = "";
    try {
      host = url ? new URL(url).hostname.toLowerCase() : "";
    } catch {
      host = "";
    }
    return {
      blocked,
      host,
      url,
      windowId: typeof tab.windowId === "number" ? tab.windowId : null,
    };
  } catch {
    return { blocked: false, host: "", url: "", windowId: null };
  }
}

export async function getSelectedTextFromActiveTab(explicitTabId = null) {
  try {
    const tab = await resolveTargetTab(explicitTabId);
    if (!tab) return "";
    if (isInsertionBlockedUrl(tab.url)) return "";

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      world: "MAIN",
      func: injectedReadSelection,
    });

    const matches = (results || [])
      .map((r) => r?.result)
      .filter((r) => r && typeof r.text === "string" && r.text.length >= 2 && r.text.length <= 120)
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));

    return matches[0]?.text || "";
  } catch {
    return "";
  }
}

export async function insertLinkIntoActiveTab(item, explicitTabId = null) {
  const safeUrl = sanitizeHttpsUrl(item?.url);
  const safeLabel = sanitizeText(item?.rotulo);
  if (!safeUrl || !safeLabel) {
    return { inserted: false, reason: "invalid-payload" };
  }

  try {
    const tab = await resolveTargetTab(explicitTabId);
    if (!tab) {
      return { inserted: false, reason: "no-accessible-tab" };
    }

    if (isInsertionBlockedUrl(tab.url)) {
      return { inserted: false, blocked: true, reason: "blocked-domain" };
    }

    const probes = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      world: "MAIN",
      func: injectedProbeEditor,
    });

    if ((probes || []).some((entry) => entry?.result?.blocked === true)) {
      return { inserted: false, blocked: true, reason: "blocked-domain" };
    }

    const ranked = (probes || [])
      .filter((entry) => entry && entry.result && entry.result.score > 0)
      .sort((a, b) => b.result.score - a.result.score);

    if (ranked.length === 0) {
      return { inserted: false, reason: "no-editable-focus" };
    }

    for (const candidate of ranked.slice(0, 3)) {
      const target =
        typeof candidate.frameId === "number"
          ? { tabId: tab.id, frameIds: [candidate.frameId] }
          : { tabId: tab.id, allFrames: false };

      const execResults = await chrome.scripting.executeScript({
        target,
        world: "MAIN",
        func: injectedInsertLink,
        args: [safeLabel, safeUrl],
      });

      const outcome = execResults?.[0]?.result;
      if (outcome && outcome.blocked) {
        return outcome;
      }
      if (outcome && outcome.inserted) {
        return outcome;
      }
    }

    return { inserted: false, reason: "injection-blocked" };
  } catch {
    return { inserted: false, reason: "injection-blocked" };
  }
}
