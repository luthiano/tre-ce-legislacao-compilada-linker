/**
 * Motor puro de inteligência normativa do painel lateral (100% client-side):
 * 1. Citação cirúrgica por dispositivo (art., §, inciso, alínea) + URL com Text Fragment (#:~:text=...).
 * 2. Busca/normalização de número de artigo para salto rápido ("Ir para Art.").
 * 3. Raio-X Normativo: cruzamento de conexões extraídas da norma com o cache local da API
 *    para exibição de status (Vigente / Revogada / Sem efeito / Portal TRE-CE / Externa).
 */

import {
  buildLinkPayload,
  canonicalizeNormUrl,
  inferOriginFromCompiladaUrl,
  isAllowedLegislacaoUrl,
  normalizeNumeroAbbreviation,
  normalizeText,
  parseNormNumberYear,
  sanitizeExternalUrl,
  sanitizeHttpsUrl,
  sanitizeText,
} from "./utils.js";

const TEXT_FRAGMENT_MAX_LEN = 72;

/**
 * Codifica um componente para URL Text Fragment (WICG Scroll-to-Text-Fragment).
 * Escapa hífens ('-') como '%2D' para evitar colisão com separadores de prefixo/sufixo.
 */
export function encodeTextFragmentPart(rawText) {
  const cleaned = sanitizeText(rawText);
  if (!cleaned) return "";
  return encodeURIComponent(cleaned).replace(/-/g, "%2D");
}

/**
 * Seleciona um trecho curto e estável (sem cortar palavras ao meio) para o Text Fragment.
 */
export function pickTextFragmentSnippet(rawText, maxLen = TEXT_FRAGMENT_MAX_LEN) {
  const cleaned = sanitizeText(rawText)
    .replace(/\(\s*(?:Reda[çc][ãa]o|Inclu[íi]d|Alterad|Acrescid|Revogad|Suprimid|Renumerad)[^)]*\)\s*$/i, "")
    .trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;

  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  const result = lastSpace >= Math.floor(maxLen * 0.55) ? cut.slice(0, lastSpace) : cut;
  return result.replace(/[,;:\-–—]+$/, "").trim();
}

/**
 * Constrói URL oficial com Scroll-to-Text-Fragment (#:~:text=...) para abrir
 * diretamente no dispositivo citado com destaque nativo no Chrome/Edge.
 */
export function buildTextFragmentUrl(baseUrl, fragmentText, { prefix = "", textEnd = "" } = {}) {
  const safeBase = sanitizeHttpsUrl(baseUrl);
  if (!safeBase) return null;

  let cleanBase = safeBase;
  try {
    const parsed = new URL(safeBase);
    parsed.hash = "";
    cleanBase = parsed.href;
  } catch {
    return safeBase;
  }

  const startSnippet = pickTextFragmentSnippet(fragmentText);
  if (!startSnippet) return cleanBase;

  const encodedStart = encodeTextFragmentPart(startSnippet);
  if (!encodedStart) return cleanBase;

  const parts = [];
  const prefixSnippet = pickTextFragmentSnippet(prefix, 28);
  if (prefixSnippet) {
    parts.push(`${encodeTextFragmentPart(prefixSnippet)}-`);
  }
  parts.push(encodedStart);

  const endSnippet = pickTextFragmentSnippet(textEnd, 28);
  if (endSnippet) {
    parts.push(encodeTextFragmentPart(endSnippet));
  }

  return `${cleanBase}#:~:text=${parts.join(",")}`;
}

/**
 * Normaliza chave de busca de artigo: "Art. 35-A", "35-a", "1º", "art 42." -> "35-a", "1", "42".
 */
export function normalizeArticleLookupKey(rawQuery) {
  const cleaned = sanitizeText(rawQuery)
    .replace(/^art(?:igo)?\.?\s*/i, "")
    .replace(/[º°.\s]+$/g, "")
    .trim();
  if (!cleaned) return "";
  const match = cleaned.match(/^0*(\d+(?:\.\d{3})*)(?:\s*-\s*([A-Za-z]+))?/);
  if (!match) return "";
  const digits = String(Number.parseInt(match[1].replace(/\./g, ""), 10));
  const suffix = match[2] ? `-${match[2].toLowerCase()}` : "";
  return `${digits}${suffix}`;
}

/**
 * Formata o número do artigo segundo a técnica legislativa (LC 95/1998):
 * 1º a 9º levam ordinal; a partir de 10, cardinal (com ponto de milhar se >= 1000).
 */
export function formatArticleOrdinal(rawNumber) {
  const key = normalizeArticleLookupKey(rawNumber);
  if (!key) return "";
  const match = key.match(/^(\d+)(-[a-z]+)?$/i);
  if (!match) return key;
  const num = Number.parseInt(match[1], 10);
  const suffix = match[2] ? match[2].toUpperCase() : "";
  if (num >= 1 && num <= 9 && !suffix) {
    return `${num}º`;
  }
  const formattedDigits = String(num).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedDigits}${suffix}`;
}

/**
 * Escolhe a preposição adequada ("da" vs "do") para o rótulo da norma.
 */
export function pickNormPreposition(normLabel) {
  const norm = normalizeText(normLabel);
  if (
    norm.startsWith("provimento") ||
    norm.startsWith("regimento") ||
    norm.startsWith("regulamento") ||
    norm.startsWith("codigo") ||
    norm.startsWith("ato") ||
    norm.startsWith("decreto") ||
    norm.startsWith("acordao")
  ) {
    return "do";
  }
  return "da";
}

/**
 * Formata o rótulo curto do dispositivo (ex.: "art. 42, § 2º, III, \"a\"").
 */
export function formatDeviceParts(device) {
  if (!device || typeof device !== "object") return "";
  const parts = [];

  const artFormatted = formatArticleOrdinal(device.article || device.artKey || "");
  if (artFormatted) {
    parts.push(`art. ${artFormatted}`);
  }

  const rawPar = sanitizeText(device.paragraph || "");
  if (rawPar) {
    if (/par[aá]grafo\s+[uú]nico/i.test(rawPar)) {
      parts.push("parágrafo único");
    } else {
      const mPar = rawPar.match(/(\d+(?:-[A-Za-z]+)?)/);
      if (mPar) {
        const pNum = Number.parseInt(mPar[1], 10);
        const pSuffix = mPar[1].includes("-") ? mPar[1].slice(mPar[1].indexOf("-")).toUpperCase() : "";
        parts.push(pNum >= 1 && pNum <= 9 && !pSuffix ? `§ ${pNum}º` : `§ ${pNum}${pSuffix}`);
      } else {
        parts.push(rawPar);
      }
    }
  }

  const rawInc = sanitizeText(device.inciso || "").toUpperCase();
  if (rawInc && /^[IVXLCDM]+(?:-[A-Z]+)?$/.test(rawInc)) {
    parts.push(rawInc);
  }

  const rawAlinea = sanitizeText(device.alinea || "")
    .replace(/[)"'“”]/g, "")
    .toLowerCase();
  if (rawAlinea && /^[a-z]{1,2}$/.test(rawAlinea)) {
    parts.push(`"${rawAlinea}"`);
  }

  return parts.join(", ");
}

/**
 * Gera a citação cirúrgica completa com URL Text Fragment, HTML clicável e texto puro.
 * Ex.: art. 42, § 2º, da Resolução TRE-CE nº 708/2018
 */
export function buildSurgicalCitation(norm, device) {
  const baseUrl = sanitizeHttpsUrl(norm?.url || device?.baseUrl || "");
  if (!baseUrl) return null;

  const normLabel = normalizeNumeroAbbreviation(norm?.rotulo || norm?.titulo || "Norma do TRE-CE");
  const deviceLabel = formatDeviceParts(device);
  const prep = pickNormPreposition(normLabel);

  const hasSubDevice = Boolean(device?.paragraph || device?.inciso || device?.alinea);
  const citationLabel = deviceLabel
    ? `${deviceLabel}${hasSubDevice ? "," : ""} ${prep} ${normLabel}`
    : normLabel;

  const url = buildTextFragmentUrl(baseUrl, device?.fragmentText || "", {
    prefix: device?.fragmentPrefix || "",
  });

  const payload = buildLinkPayload({ rotulo: citationLabel, url });
  if (!payload) return null;

  return {
    rotulo: citationLabel,
    deviceLabel: deviceLabel || normLabel,
    url,
    html: payload.html,
    text: payload.text,
  };
}

/**
 * Localiza o artigo mais compatível na lista indexada a partir do que o usuário digitou.
 */
export function findArticleMatch(articles, rawQuery) {
  if (!Array.isArray(articles) || articles.length === 0) return null;
  const key = normalizeArticleLookupKey(rawQuery);
  if (!key) return null;

  const exactActive = articles.find((a) => a.artKey === key && !a.revoked);
  if (exactActive) return exactActive;

  const exactAny = articles.find((a) => a.artKey === key);
  if (exactAny) return exactAny;

  const prefixActive = articles.find((a) => a.artKey.startsWith(key) && !a.revoked);
  if (prefixActive) return prefixActive;

  return articles.find((a) => a.artKey.startsWith(key)) || null;
}

/* ==================== Raio-X Normativo (Conexões e Vigência) ==================== */

const WHOLE_NORM_REVOCATION_RE =
  /(revoga|torna\s+sem\s+efeito)\s+(?:integralmente\s+|na\s+íntegra\s+|na\s+integra\s+|totalmente\s+)?(?:a\s+|as\s+|o\s+|os\s+)?(portaria(?:\s+conjunta|\s+cre(?:-ce|\/ce)?|\s+tre(?:-ce|\/ce)?)?|resolu[çc][ãa]o(?:\s+tre(?:-ce|\/ce)?)?|provimento(?:\s+cre(?:-ce|\/ce)?)?)\s*(?:n\.?\s*[º°o.]?\s*)?0*(\d+(?:\.\d{3})*)(?:\s*\/\s*(\d{2,4})|[^.;]{0,45}?\bde\s+(\d{4}))/gi;

function normGroupKindFromText(rawKind) {
  const norm = normalizeText(rawKind);
  if (norm.includes("resolucao")) return "resolucao";
  if (norm.includes("provimento")) return "provimento";
  if (norm.includes("portaria conjunta")) return "portaria-conjunta";
  if (norm.includes("portaria cre")) return "portaria-cre";
  if (norm.includes("portaria")) return "portaria";
  return "";
}

function normGroupKindFromOrigin(origin) {
  if (origin === "resolucoes") return "resolucao";
  if (origin === "provimentos") return "provimento";
  if (origin === "conjuntas") return "portaria-conjunta";
  if (origin === "cre") return "portaria-cre";
  return "portaria";
}

function buildNormLookupKeys(originOrKind, numeroAno) {
  const cleanNa = sanitizeText(numeroAno).replace(/\./g, "");
  if (!cleanNa) return [];
  const keys = [];
  const kind = normGroupKindFromOrigin(originOrKind) || normGroupKindFromText(originOrKind);
  if (kind) keys.push(`${kind}:${cleanNa}`);
  if (kind.startsWith("portaria")) keys.push(`portaria:${cleanNa}`);
  return Array.from(new Set(keys));
}

function detectExplicitSituacaoStatus(rawSituacao, rawTitle = "", rawEmenta = "") {
  const sit = normalizeText(rawSituacao);
  if (sit) {
    if (sit.includes("sem efeito")) return "sem-efeito";
    if (sit.includes("revogad") || sit.includes("extint")) return "revogada";
    if (sit.includes("vigent") || sit.includes("em vigor") || sit.includes("ativ")) return "vigente";
  }

  const title = normalizeText(rawTitle);
  if (title.includes("tornada sem efeito") || title.includes("(sem efeito")) return "sem-efeito";
  if (/\(\s*revogad[oa]\b/.test(title) || title.includes("revogada pela")) return "revogada";

  const ementa = normalizeText(rawEmenta);
  if (/\(\s*revogad[oa]\b/.test(ementa) || /\(\s*tornad[oa]\s+sem\s+efeito\b/.test(ementa)) {
    return ementa.includes("sem efeito") ? "sem-efeito" : "revogada";
  }

  return "";
}

/**
 * Indexa sinais de revogação a partir do cache local da API:
 * - Campo `situacao` (quando preenchido pela API) e marcadores explícitos no título/ementa;
 * - Ementas de outras normas em cache que revogam integralmente uma norma ("Revoga a Portaria TRE-CE nº 861/2026"),
 *   descartando revogações parciais de dispositivos ("Revoga o § 2º do art. 12 da...").
 */
export function buildRevocationIndex(cachedNorms = []) {
  const byUrl = new Map();
  const byKey = new Map();
  const revocationsByKey = new Map();

  for (const item of cachedNorms || []) {
    if (!item || !item.url) continue;
    const canonUrl = canonicalizeNormUrl(item.url);
    if (canonUrl) byUrl.set(canonUrl, item);

    const parsed = parseNormNumberYear(item);
    const keys = buildNormLookupKeys(item.origin, parsed.numeroAno);
    for (const k of keys) {
      if (!byKey.has(k)) byKey.set(k, item);
    }

    const ementa = sanitizeText(item.ementa || "");
    if (!ementa || !/(?:revoga|sem\s+efeito)/i.test(ementa)) continue;

    WHOLE_NORM_REVOCATION_RE.lastIndex = 0;
    let m;
    while ((m = WHOLE_NORM_REVOCATION_RE.exec(ementa)) !== null) {
      // Confere o texto imediatamente antes da correspondência para ignorar revogação parcial de dispositivo
      const before = ementa.slice(Math.max(0, m.index - 24), m.index);
      if (/\b(?:art|artigo|§|par[aá]grafo|inciso|al[íi]nea|item|dispositivo|anexo|corrigenda)\b/i.test(before)) {
        continue;
      }
      const verb = normalizeText(m[1]);
      const kind = normGroupKindFromText(m[2]);
      const numDigits = String(Number.parseInt(m[3].replace(/\./g, ""), 10));
      const rawYear = m[4] || m[5] || "";
      const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
      if (!kind || !numDigits || !year) continue;

      const targetNa = `${numDigits}/${year}`;
      const status = verb.includes("sem efeito") ? "sem-efeito" : "revogada";
      const rec = {
        status,
        byLabel: item.rotulo || item.titulo || "",
        byUrl: canonUrl || item.url,
      };
      const targetKeys = [`${kind}:${targetNa}`];
      if (kind.startsWith("portaria")) targetKeys.push(`portaria:${targetNa}`);
      for (const tk of targetKeys) {
        if (!revocationsByKey.has(tk)) {
          revocationsByKey.set(tk, rec);
        }
      }
    }
  }

  return { byUrl, byKey, revocationsByKey };
}

function detectExternalDomainLabel(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (host.includes("planalto.gov.br")) return "Planalto";
    if (host.includes("tse.jus.br")) return "TSE";
    if (host.includes("cnj.jus.br")) return "CNJ";
    if (host.includes("camara.leg.br")) return "Câmara";
    if (host.includes("senado.leg.br")) return "Senado";
    if (host.includes("tre-ce.jus.br")) return "Portal TRE-CE";
    return "Externa";
  } catch {
    return "Externa";
  }
}

const ROLE_PRIORITY = {
  alteradora: 0,
  vide: 1,
  citada: 2,
  referencia: 3,
};

/**
 * Enriquece as conexões extraídas do HTML da norma com metadados e status do cache local.
 */
export function enrichNormConnections(rawConnections = [], cachedNorms = []) {
  const index = buildRevocationIndex(cachedNorms);
  const enriched = [];

  for (const raw of rawConnections || []) {
    const safeUrl = sanitizeExternalUrl(raw?.url);
    if (!safeUrl) continue;

    const isInternal = isAllowedLegislacaoUrl(safeUrl);
    const canonUrl = isInternal ? canonicalizeNormUrl(safeUrl) : safeUrl;
    const rawLabel = normalizeNumeroAbbreviation(raw?.label || "");
    const role = ROLE_PRIORITY[raw?.role] !== undefined ? raw.role : "citada";
    const count = Number.isFinite(Number(raw?.count)) ? Math.max(1, Number(raw.count)) : 1;

    let matchedNorm = canonUrl ? index.byUrl.get(canonUrl) : null;

    // Fallback por tipo + número/ano para links do TRE-CE com slug levemente diferente
    const inferredOrigin = isInternal ? inferOriginFromCompiladaUrl(safeUrl, rawLabel) : "";
    const parsedFromLabel = parseNormNumberYear({
      titulo: rawLabel,
      fallbackYear: (safeUrl.match(/\/(19\d{2}|20\d{2})\//) || [])[1] || "",
    });
    const lookupKeys = isInternal ? buildNormLookupKeys(inferredOrigin, parsedFromLabel.numeroAno) : [];

    if (!matchedNorm && lookupKeys.length > 0) {
      for (const k of lookupKeys) {
        if (index.byKey.has(k)) {
          matchedNorm = index.byKey.get(k);
          break;
        }
      }
    }

    let status = "externa";
    let statusLabel = detectExternalDomainLabel(safeUrl);
    let statusDetail = "";

    if (isInternal) {
      let revocationHit = null;
      const checkKeys = matchedNorm
        ? buildNormLookupKeys(matchedNorm.origin, matchedNorm.numeroAno)
        : lookupKeys;
      for (const k of checkKeys) {
        if (index.revocationsByKey.has(k)) {
          revocationHit = index.revocationsByKey.get(k);
          break;
        }
      }

      const explicitStatus = matchedNorm
        ? detectExplicitSituacaoStatus(matchedNorm.situacao, matchedNorm.titulo, matchedNorm.ementa)
        : "";

      if (explicitStatus === "sem-efeito" || revocationHit?.status === "sem-efeito") {
        status = "sem-efeito";
        statusLabel = "Sem efeito";
        statusDetail = revocationHit?.byLabel ? `Tornada sem efeito por ${revocationHit.byLabel}` : "";
      } else if (explicitStatus === "revogada" || revocationHit?.status === "revogada") {
        status = "revogada";
        statusLabel = "Revogada";
        statusDetail = revocationHit?.byLabel ? `Revogada por ${revocationHit.byLabel}` : "";
      } else if (explicitStatus === "vigente" || matchedNorm) {
        status = "vigente";
        statusLabel = "Vigente";
      } else {
        status = "portal";
        statusLabel = "Portal TRE-CE";
      }
    }

    const displayLabel = matchedNorm?.rotulo || rawLabel || safeUrl;
    const ementa = sanitizeText(matchedNorm?.ementa || raw?.context || "");

    enriched.push({
      url: canonUrl || safeUrl,
      label: displayLabel,
      ementa,
      role,
      count,
      isInternal,
      status,
      statusLabel,
      statusDetail,
      firstNodeId: sanitizeText(raw?.firstNodeId || ""),
    });
  }

  enriched.sort((a, b) => {
    const revA = a.status === "revogada" || a.status === "sem-efeito" ? 0 : 1;
    const revB = b.status === "revogada" || b.status === "sem-efeito" ? 0 : 1;
    const roleDiff = (ROLE_PRIORITY[a.role] ?? 9) - (ROLE_PRIORITY[b.role] ?? 9);
    if (roleDiff !== 0) return roleDiff;
    if (revA !== revB) return revA - revB;
    if (a.isInternal !== b.isInternal) return a.isInternal ? -1 : 1;
    if (b.count !== a.count) return b.count - a.count;
    return a.label.localeCompare(b.label, "pt-BR");
  });

  return enriched;
}
