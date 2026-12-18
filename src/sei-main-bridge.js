/**
 * Ponte no mundo principal (`world: "MAIN"`) para páginas do SEI no domínio *.tre-ce.jus.br.
 */
(() => {
  if (window.__TRE_CE_LINKER_BRIDGE__) return;

  const host = String(window.location?.hostname || "").toLowerCase();
  if (host === "adm.justicaeleitoral.jus.br" || host.endsWith(".adm.justicaeleitoral.jus.br")) {
    return;
  }

  function looksLikeSeiContext() {
    const href = String(window.location?.href || "").toLowerCase();
    if (
      href.includes("/sei/") ||
      href.includes("editor_montar") ||
      href.includes("documento_editar") ||
      href.includes("controlador.php")
    ) {
      return true;
    }
    return Boolean(
      document.querySelector(".ck-editor__editable, .cke_editable, #frmEditor") ||
        window.CKEDITOR ||
        window.inicializadorDll
    );
  }

  if (!looksLikeSeiContext()) return;

  const state = {
    lastCk5: null,
    lastCk4: null,
    lastEditableEl: null,
    lastRange: null,
    lastSelectionText: "",
    lastSelectionAt: 0,
    lastActivityAt: 0,
  };

  function cleanText(raw) {
    if (!raw) return "";
    return String(raw).replace(/\s+/g, " ").trim();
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

  function findAllCk5Instances() {
    const found = [];
    const seen = new Set();
    const add = (ed) => {
      if (isCk5Instance(ed) && !seen.has(ed)) {
        seen.add(ed);
        found.push(ed);
      }
    };

    try {
      for (const el of document.querySelectorAll(".ck-editor__editable")) {
        if (el.ckeditorInstance) add(el.ckeditorInstance);
      }
    } catch {
      // ignora
    }

    try {
      const roots = [
        window.inicializadorDll,
        window.editor,
        window.seiEditor,
        window.ckEditor,
        window.objEditor,
      ];
      for (const obj of roots) {
        if (!obj || typeof obj !== "object") continue;
        add(obj);
        add(obj.editor);
        add(obj.instancia);
        add(obj.ckeditor);
        if (obj.editores && typeof obj.editores === "object") {
          for (const v of Object.values(obj.editores)) add(v);
        }
        if (obj.instances && typeof obj.instances === "object") {
          for (const v of Object.values(obj.instances)) add(v);
        }
      }
    } catch {
      // ignora
    }

    if (found.length === 0) {
      try {
        for (const key of Object.keys(window)) {
          if (!/editor|ck|sei|dll/i.test(key)) continue;
          const val = window[key];
          if (!val || typeof val !== "object") continue;
          add(val);
          add(val.editor);
          add(val.instancia);
        }
      } catch {
        // ignora
      }
    }

    return found;
  }

  function readCk5Selection(ed) {
    try {
      const sel = ed.model.document.selection;
      if (!sel || sel.isCollapsed) return "";
      const range = sel.getFirstRange();
      if (!range) return "";
      let text = "";
      for (const item of range.getItems()) {
        if (item && typeof item.is === "function" && (item.is("$text") || item.is("$textProxy"))) {
          text += item.data || "";
        }
      }
      return cleanText(text);
    } catch {
      return "";
    }
  }

  function findActiveCk4() {
    try {
      if (!window.CKEDITOR || !window.CKEDITOR.instances) return null;
      const instances = Object.values(window.CKEDITOR.instances).filter(Boolean);
      if (instances.length === 0) return null;
      return (
        window.CKEDITOR.currentInstance ||
        instances.find((i) => i.focusManager && i.focusManager.hasFocus) ||
        instances.find((i) => {
          const s = i.getSelection && i.getSelection();
          return s && s.getSelectedText && s.getSelectedText().trim().length > 0;
        }) ||
        state.lastCk4 ||
        instances.find((i) => !i.readOnly) ||
        instances[0]
      );
    } catch {
      return null;
    }
  }

  function findEditableAncestor(node) {
    let cur = node && node.nodeType !== 1 ? node.parentElement : node;
    while (cur && cur.nodeType === 1) {
      if (cur.isContentEditable) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function captureSnapshot(eventTarget) {
    const now = Date.now();
    const targetEl = eventTarget && eventTarget.nodeType === 1 ? eventTarget : document.activeElement;
    const editable = findEditableAncestor(targetEl);

    if (editable) {
      state.lastEditableEl = editable;
      state.lastActivityAt = now;
      if (editable.ckeditorInstance && isCk5Instance(editable.ckeditorInstance)) {
        state.lastCk5 = editable.ckeditorInstance;
      }
    }

    const ck5List = findAllCk5Instances();
    for (const ed of ck5List) {
      const selTxt = readCk5Selection(ed);
      if (selTxt) {
        state.lastCk5 = ed;
        state.lastSelectionText = selTxt;
        state.lastSelectionAt = now;
        state.lastActivityAt = now;
      }
    }
    if (!state.lastCk5 && ck5List.length > 0) {
      state.lastCk5 = ck5List[0];
    }

    const ck4 = findActiveCk4();
    if (ck4) {
      state.lastCk4 = ck4;
      try {
        const s = ck4.getSelection && ck4.getSelection();
        const txt = cleanText(s && s.getSelectedText ? s.getSelectedText() : "");
        if (txt) {
          state.lastSelectionText = txt;
          state.lastSelectionAt = now;
          state.lastActivityAt = now;
        }
      } catch {
        // ignora
      }
    }

    try {
      const domSel = window.getSelection ? window.getSelection() : null;
      if (domSel && domSel.rangeCount > 0) {
        const r = domSel.getRangeAt(0);
        const anc = findEditableAncestor(r.commonAncestorContainer);
        if (anc) {
          state.lastEditableEl = anc;
          state.lastRange = r.cloneRange();
          state.lastActivityAt = now;
        }
        const domTxt = cleanText(domSel.toString());
        if (domTxt) {
          state.lastSelectionText = domTxt;
          state.lastSelectionAt = now;
        }
      }
    } catch {
      // ignora
    }
  }

  document.addEventListener("focusin", (e) => captureSnapshot(e.target), true);
  document.addEventListener("mouseup", (e) => captureSnapshot(e.target), true);
  document.addEventListener("keyup", (e) => captureSnapshot(e.target), true);
  document.addEventListener("selectionchange", () => captureSnapshot(document.activeElement), true);

  function readSelection() {
    const ck5List = findAllCk5Instances();
    if (state.lastCk5 && !ck5List.includes(state.lastCk5)) ck5List.unshift(state.lastCk5);
    for (const ed of ck5List) {
      const txt = readCk5Selection(ed);
      if (txt) return { text: txt, source: "sei-ckeditor5", priority: 110 };
    }

    const ck4 = findActiveCk4();
    if (ck4) {
      try {
        const s = ck4.getSelection && ck4.getSelection();
        const txt = cleanText(s && s.getSelectedText ? s.getSelectedText() : "");
        if (txt) return { text: txt, source: "sei-ckeditor4", priority: 105 };
      } catch {
        // ignora
      }
    }

    try {
      const domSel = window.getSelection ? window.getSelection() : null;
      const domTxt = cleanText(domSel ? domSel.toString() : "");
      if (domTxt) return { text: domTxt, source: "sei-dom", priority: 95 };
    } catch {
      // ignora
    }

    if (state.lastSelectionText && Date.now() - state.lastSelectionAt < 10000) {
      return { text: state.lastSelectionText, source: "sei-cached-selection", priority: 92 };
    }

    return { text: "", source: "none", priority: 0 };
  }

  function probe() {
    const ck5List = findAllCk5Instances();
    if (state.lastCk5 || ck5List.length > 0) {
      const hasSel = ck5List.some((e) => Boolean(readCk5Selection(e)));
      if (hasSel) return { score: 105, kind: "sei-ck5-selection" };
      if (state.lastActivityAt > 0) return { score: 99, kind: "sei-ck5-recent" };
      return { score: 88, kind: "sei-ck5" };
    }
    const ck4 = findActiveCk4();
    if (ck4) {
      return { score: state.lastActivityAt > 0 ? 98 : 86, kind: "sei-ck4" };
    }
    if (state.lastEditableEl && document.contains(state.lastEditableEl)) {
      return { score: 94, kind: "sei-last-editable" };
    }
    if (document.querySelector(".ck-editor__editable[contenteditable='true']")) {
      return { score: 84, kind: "sei-ck5-dom" };
    }
    if (document.body && (document.designMode === "on" || document.body.isContentEditable)) {
      return { score: 80, kind: "sei-editable-body" };
    }
    return { score: 0, kind: "none" };
  }

  function trySyntheticPaste(targetEl, label, url) {
    try {
      if (typeof ClipboardEvent !== "function" || typeof DataTransfer !== "function") return false;

      if (typeof targetEl.focus === "function") targetEl.focus();
      if (state.lastRange && targetEl.contains(state.lastRange.commonAncestorContainer)) {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(state.lastRange);
        }
      }

      const html = `<a href="${escHtml(url)}">${escHtml(label)}</a>`;
      const dt = new DataTransfer();
      dt.setData("text/html", html);
      dt.setData("text/plain", `${label} (${url})`);

      const beforeCount = targetEl.querySelectorAll("a[href]").length;
      const evt = new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      targetEl.dispatchEvent(evt);

      const afterLinks = Array.from(targetEl.querySelectorAll("a[href]"));
      return (
        afterLinks.length > beforeCount ||
        afterLinks.some((a) => a.getAttribute("href") === url && a.textContent.includes(label))
      );
    } catch {
      return false;
    }
  }

  function insertLink(safeLabel, safeUrl) {
    try {
      const parsed = new URL(safeUrl);
      if (parsed.protocol !== "https:") return { inserted: false, reason: "invalid-url" };
    } catch {
      return { inserted: false, reason: "invalid-url" };
    }

    const ck5Candidates = findAllCk5Instances();
    const ck5 =
      (state.lastCk5 && isCk5Instance(state.lastCk5) ? state.lastCk5 : null) ||
      ck5Candidates.find((e) => !e.model.document.selection.isCollapsed) ||
      ck5Candidates[0];

    if (ck5) {
      try {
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
        } else if (
          ck5.data &&
          ck5.data.processor &&
          typeof ck5.data.processor.toView === "function" &&
          typeof ck5.data.toModel === "function"
        ) {
          const html = `<a href="${escHtml(safeUrl)}">${escHtml(safeLabel)}</a>${hadSelection ? "" : "&nbsp;"}`;
          const viewFrag = ck5.data.processor.toView(html);
          const modelFrag = ck5.data.toModel(viewFrag);
          ck5.model.insertContent(modelFrag);
        }

        if (ck5.editing && ck5.editing.view && typeof ck5.editing.view.focus === "function") {
          ck5.editing.view.focus();
        }
        state.lastSelectionText = "";
        return { inserted: true, target: "sei-ckeditor5" };
      } catch {
        // segue para fallback paste / ck4
      }
    }

    const ck5El =
      (state.lastEditableEl &&
      document.contains(state.lastEditableEl) &&
      state.lastEditableEl.classList.contains("ck-editor__editable")
        ? state.lastEditableEl
        : null) ||
      document.querySelector(".ck-editor__editable.ck-focused") ||
      document.querySelector(".ck-editor__editable[contenteditable='true']");

    if (ck5El && trySyntheticPaste(ck5El, safeLabel, safeUrl)) {
      state.lastSelectionText = "";
      return { inserted: true, target: "sei-ckeditor5-paste" };
    }

    const ck4 = findActiveCk4();
    if (ck4 && !ck4.readOnly && typeof ck4.insertHtml === "function") {
      try {
        const s = ck4.getSelection && ck4.getSelection();
        const hadSel = Boolean(s && s.getSelectedText && s.getSelectedText().trim());
        const html = `<a href="${escHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(safeLabel)}</a>${hadSel ? "" : "&nbsp;"}`;
        if (typeof ck4.focus === "function") ck4.focus();
        ck4.insertHtml(html);
        state.lastSelectionText = "";
        return { inserted: true, target: "sei-ckeditor4" };
      } catch {
        // segue para fallback DOM
      }
    }

    const editableTarget =
      (state.lastEditableEl &&
      document.contains(state.lastEditableEl) &&
      !state.lastEditableEl.classList.contains("ck-editor__editable")
        ? state.lastEditableEl
        : null) ||
      (document.body && (document.designMode === "on" || document.body.isContentEditable)
        ? document.body
        : null);

    if (editableTarget) {
      try {
        const anchor = document.createElement("a");
        anchor.setAttribute("href", safeUrl);
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer");
        anchor.textContent = safeLabel;

        const sel = window.getSelection();
        let range = null;
        if (sel && sel.rangeCount > 0 && editableTarget.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          range = sel.getRangeAt(0);
        } else if (state.lastRange && editableTarget.contains(state.lastRange.commonAncestorContainer)) {
          range = state.lastRange;
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }

        if (range) {
          const hadSel = !range.collapsed;
          range.deleteContents();
          const frag = document.createDocumentFragment();
          frag.appendChild(anchor);
          let lastNode = anchor;
          if (!hadSel) {
            const sp = document.createTextNode(" ");
            frag.appendChild(sp);
            lastNode = sp;
          }
          range.insertNode(frag);
          if (sel) {
            const next = document.createRange();
            next.setStartAfter(lastNode);
            next.collapse(true);
            sel.removeAllRanges();
            sel.addRange(next);
          }
        } else {
          editableTarget.appendChild(anchor);
          editableTarget.appendChild(document.createTextNode(" "));
        }
        editableTarget.dispatchEvent(new Event("input", { bubbles: true }));
        state.lastSelectionText = "";
        return { inserted: true, target: "sei-contenteditable" };
      } catch {
        // segue
      }
    }

    return { inserted: false, reason: "sei-no-editor" };
  }

  window.__TRE_CE_LINKER_BRIDGE__ = {
    readSelection,
    probe,
    insertLink,
  };
})();
