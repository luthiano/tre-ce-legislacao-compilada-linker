/**
 * Cópia rica (HTML clicável + texto puro) para área de transferência.
 * Compatível com SEI/CKEditor, Google Docs, Word e Gmail.
 */

import { buildLinkPayload } from "./utils.js";

/**
 * Grava simultaneamente `text/html` e `text/plain` no clipboard.
 * @param {{ rotulo: string, url: string }} item
 * @returns {Promise<{ ok: boolean, mode: "rich" | "fallback-rich" | "plain" | "error", error?: string }>}
 */
export async function copyNormLink(item) {
  const payload = buildLinkPayload(item);
  if (!payload) {
    return { ok: false, mode: "error", error: "URL ou rótulo inválido." };
  }

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === "function" &&
    typeof ClipboardItem !== "undefined"
  ) {
    try {
      const htmlBlob = new Blob([payload.html], { type: "text/html" });
      const textBlob = new Blob([payload.text], { type: "text/plain" });
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": htmlBlob,
          "text/plain": textBlob,
        }),
      ]);
      return { ok: true, mode: "rich" };
    } catch {
      // Continua para fallback seguro
    }
  }

  if (typeof document !== "undefined" && typeof document.execCommand === "function") {
    try {
      const copied = copyViaCopyEvent(payload.html, payload.text);
      if (copied) {
        return { ok: true, mode: "fallback-rich" };
      }
    } catch {
      // Continua para texto simples
    }
  }

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(payload.text);
      return { ok: true, mode: "plain" };
    } catch (err) {
      return { ok: false, mode: "error", error: err?.message || "Falha ao copiar." };
    }
  }

  return { ok: false, mode: "error", error: "Área de transferência indisponível." };
}

function copyViaCopyEvent(html, text) {
  let handled = false;
  const onCopy = (event) => {
    if (!event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData("text/html", html);
    event.clipboardData.setData("text/plain", text);
    handled = true;
  };

  document.addEventListener("copy", onCopy, true);
  try {
    const ok = document.execCommand("copy");
    return Boolean(ok && handled);
  } finally {
    document.removeEventListener("copy", onCopy, true);
  }
}
