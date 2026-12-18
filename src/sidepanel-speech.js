/**
 * Utilitários puros para leitura em voz alta nativa via Web Speech API (speechSynthesis).
 * Segmenta textos longos em blocos respeitando parágrafos e pontuação para evitar cortes
 * silenciosos no motor de síntese de fala do Chromium.
 */

export const DEFAULT_SPEECH_CHUNK_MAX = 240;

export function pickPreferredPortugueseVoice(voices) {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const normalizeLang = (v) => String(v?.lang || "").toLowerCase().replace("_", "-");
  const normalizeName = (v) => String(v?.name || "").toLowerCase();

  const ptBrVoices = voices.filter((v) => normalizeLang(v).startsWith("pt-br"));
  const pool =
    ptBrVoices.length > 0
      ? ptBrVoices
      : voices.filter((v) => normalizeLang(v).startsWith("pt"));

  if (pool.length === 0) return null;

  const scoreVoice = (v) => {
    const name = normalizeName(v);
    let score = 0;
    if (normalizeLang(v) === "pt-br") score += 40;
    if (name.includes("natural") || name.includes("neural")) score += 35;
    if (name.includes("francisca") || name.includes("antonio") || name.includes("thalita")) score += 30;
    if (name.includes("google") && name.includes("portugu")) score += 20;
    if (name.includes("microsoft") && (name.includes("brazil") || name.includes("brasil") || name.includes("maria") || name.includes("daniel"))) {
      score += 18;
    }
    if (v.localService) score += 8;
    if (v.default) score += 4;
    return score;
  };

  return [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

export function splitTextIntoSpeechChunks(rawText, maxLen = DEFAULT_SPEECH_CHUNK_MAX) {
  const limit = Number.isFinite(maxLen) && maxLen >= 60 ? Math.floor(maxLen) : DEFAULT_SPEECH_CHUNK_MAX;
  const cleaned = String(rawText || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u200b\ufeff]/g, " ")
    .trim();

  if (!cleaned) return [];

  const paragraphs = cleaned
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const chunks = [];

  const pushLongSegment = (segment) => {
    let remaining = segment.trim();
    while (remaining.length > limit) {
      let cut = -1;
      const slice = remaining.slice(0, limit + 1);
      const punctMatch = slice.match(/^(.*[,;:])\s+/);
      if (punctMatch && punctMatch[1].length >= Math.floor(limit * 0.45)) {
        cut = punctMatch[1].length;
      } else {
        const lastSpace = slice.lastIndexOf(" ");
        cut = lastSpace >= Math.floor(limit * 0.4) ? lastSpace : limit;
      }
      const head = remaining.slice(0, cut).trim();
      if (head) chunks.push(head);
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) chunks.push(remaining);
  };

  for (const para of paragraphs) {
    if (para.length <= limit) {
      chunks.push(para);
      continue;
    }

    const sentences = para
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    let buffer = "";
    for (const sentence of sentences) {
      if (sentence.length > limit) {
        if (buffer) {
          chunks.push(buffer);
          buffer = "";
        }
        pushLongSegment(sentence);
        continue;
      }
      if (!buffer) {
        buffer = sentence;
      } else if (buffer.length + 1 + sentence.length <= limit) {
        buffer = `${buffer} ${sentence}`;
      } else {
        chunks.push(buffer);
        buffer = sentence;
      }
    }
    if (buffer) chunks.push(buffer);
  }

  return chunks;
}
