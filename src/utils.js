/**
 * Utilitários puros de sanitização, normalização, formatação SEI,
 * regulamentações especiais e busca multi-norma.
 * Sem dependências externas e sem acesso direto ao DOM.
 */

export const ORIGINS = {
  ALL: "todas",
  FAVORITAS: "favoritas",
  TRE_CE: "tre-ce",
  CRE: "cre",
  CONJUNTAS: "conjuntas",
  RESOLUCOES: "resolucoes",
  PROVIMENTOS: "provimentos",
};

export const LEGISLACAO_COMPILADA_HOME_URL = "https://www.tre-ce.jus.br/legislacao/compilada/";

export const BLOCKED_INSERTION_HOSTS = ["adm.justicaeleitoral.jus.br"];

export const ALLOWED_SIDEPANEL_HOSTS = [
  "www.tre-ce.jus.br",
  "tre-ce.jus.br",
];

export const LEGISLACAO_COMPILADA_PATH_PREFIX = "/legislacao/compilada";

export const ADM_LEGISLACAO_BASE_URL = "https://adm.justicaeleitoral.jus.br/tre-ce/legislacao/compilada";

export const ORIGIN_META = {
  [ORIGINS.TRE_CE]: {
    id: ORIGINS.TRE_CE,
    chipLabel: "Port. TRE-CE",
    badgeLabel: "TRE-CE",
    prefix: "Portaria TRE-CE",
    yearGroup: "portarias",
  },
  [ORIGINS.CRE]: {
    id: ORIGINS.CRE,
    chipLabel: "Port. CRE-CE",
    badgeLabel: "CRE-CE",
    prefix: "Portaria CRE-CE",
    yearGroup: "portarias",
  },
  [ORIGINS.CONJUNTAS]: {
    id: ORIGINS.CONJUNTAS,
    chipLabel: "Conjuntas",
    badgeLabel: "Conjunta",
    prefix: "Portaria Conjunta",
    yearGroup: "portarias",
  },
  [ORIGINS.RESOLUCOES]: {
    id: ORIGINS.RESOLUCOES,
    chipLabel: "Resoluções",
    badgeLabel: "Resolução",
    prefix: "Resolução TRE-CE",
    yearGroup: "resolucoes",
  },
  [ORIGINS.PROVIMENTOS]: {
    id: ORIGINS.PROVIMENTOS,
    chipLabel: "Provimentos",
    badgeLabel: "Provimento",
    prefix: "Provimento CRE-CE",
    yearGroup: "provimentos",
  },
};

export const SPECIAL_REGULATIONS = [
  {
    id: "especial:regimento-interno",
    canonicalName: "Regimento Interno",
    matchPhrase: "regimento interno",
    resolutionRef: "Resolução TRE-CE nº 708/2018",
    numero: "708",
    ano: "2018",
    numeroAno: "708/2018",
    origin: ORIGINS.RESOLUCOES,
    url: "https://www.tre-ce.jus.br/legislacao/compilada/resolucao/2018/resolucao-no-708-de-2-de-agosto-de-2018",
    ementa:
      "Link para a Resolução TRE-CE nº 708/2018 · Institui o Regimento Interno do Tribunal Regional Eleitoral do Ceará.",
  },
  {
    id: "especial:regulamento-da-secretaria",
    canonicalName: "Regulamento da Secretaria",
    matchPhrase: "regulamento da secretaria",
    resolutionRef: "Resolução TRE-CE nº 1.083/2025",
    numero: "1083",
    ano: "2025",
    numeroAno: "1083/2025",
    origin: ORIGINS.RESOLUCOES,
    url: "https://www.tre-ce.jus.br/legislacao/compilada/resolucao/2025/resolucao-no-1-083-de-24-de-outubro-de-2025",
    ementa:
      "Link para a Resolução TRE-CE nº 1.083/2025 · Dispõe sobre o Regulamento da Secretaria do Tribunal Regional Eleitoral do Ceará.",
  },
  {
    id: "especial:codigo-de-etica",
    canonicalName: "Código de Ética",
    matchPhrase: "codigo de etica",
    resolutionRef: "Resolução TRE-CE nº 601/2015",
    numero: "601",
    ano: "2015",
    numeroAno: "601/2015",
    origin: ORIGINS.RESOLUCOES,
    url: "https://www.tre-ce.jus.br/legislacao/compilada/resolucao/2015/resolucao-no-601-de-21-de-outubro-de-2015",
    ementa:
      "Link para a Resolução TRE-CE nº 601/2015 · Institui o Código de Ética dos Servidores do Tribunal Regional Eleitoral do Ceará.",
  },
];

export function normalizeText(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeText(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeNumeroAbbreviation(value) {
  const cleaned = sanitizeText(value);
  if (!cleaned) return "";
  return cleaned
    .replace(/\bn\.\s*[º°]/gi, (match) => (match[0] === "N" ? "Nº" : "nº"))
    .replace(/\bn°/gi, (match) => (match[0] === "N" ? "Nº" : "nº"));
}

export function escapeHtml(value) {
  return sanitizeText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeHttpsUrl(rawUrl) {
  const cleaned = sanitizeText(rawUrl);
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function sanitizeExternalUrl(rawUrl) {
  const cleaned = sanitizeText(rawUrl);
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.hostname) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function isInsertionBlockedUrl(rawUrl) {
  const cleaned = sanitizeText(rawUrl);
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase();
    return BLOCKED_INSERTION_HOSTS.some(
      (blocked) => host === blocked || host.endsWith(`.${blocked}`)
    );
  } catch {
    return false;
  }
}

export function isAllowedLegislacaoUrl(rawUrl) {
  const safeUrl = sanitizeHttpsUrl(rawUrl);
  if (!safeUrl) return false;
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_SIDEPANEL_HOSTS.includes(host)) return false;
    const pathname = parsed.pathname.toLowerCase();
    return (
      pathname === LEGISLACAO_COMPILADA_PATH_PREFIX ||
      pathname.startsWith(`${LEGISLACAO_COMPILADA_PATH_PREFIX}/`)
    );
  } catch {
    return false;
  }
}

export function canonicalizeNormUrl(rawUrl) {
  const safeUrl = sanitizeHttpsUrl(rawUrl);
  if (!safeUrl) return null;
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();
    if (host === "tre-ce.jus.br") {
      parsed.hostname = "www.tre-ce.jus.br";
    }
    if (isAllowedLegislacaoUrl(parsed.href)) {
      parsed.hash = "";
      parsed.search = "";
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
      return parsed.href;
    }
    return safeUrl;
  } catch {
    return safeUrl;
  }
}

export function buildAdmEditUrl(rawUrl) {
  if (!isAllowedLegislacaoUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    const rest = parsed.pathname
      .slice(LEGISLACAO_COMPILADA_PATH_PREFIX.length)
      .replace(/^\/+|\/+$/g, "");
    return rest ? `${ADM_LEGISLACAO_BASE_URL}/${rest}` : ADM_LEGISLACAO_BASE_URL;
  } catch {
    return null;
  }
}

export function isIndividualNormUrl(rawUrl) {
  if (!isAllowedLegislacaoUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    const rest = parsed.pathname
      .slice(LEGISLACAO_COMPILADA_PATH_PREFIX.length)
      .replace(/^\/+|\/+$/g, "");
    if (!rest) return false;
    const segments = rest.split("/").filter(Boolean);
    if (segments.some((seg) => seg.startsWith("@@"))) return false;
    // Estrutura padrão do portal: /<tipo>/<ano>/<slug-da-norma> (ou /<tipo>/<slug-especial>)
    if (segments.length >= 3) return true;
    if (segments.length === 2 && !/^\d{4}$/.test(segments[1])) return true;
    return false;
  } catch {
    return false;
  }
}

export function inferOriginFromCompiladaUrl(rawUrl, rawTitle = "") {
  const titleNorm = normalizeText(rawTitle);
  if (titleNorm.startsWith("portaria conjunta")) return ORIGINS.CONJUNTAS;
  if (titleNorm.startsWith("portaria cre") || titleNorm.includes("portaria da cre")) return ORIGINS.CRE;
  if (titleNorm.startsWith("provimento")) return ORIGINS.PROVIMENTOS;
  if (titleNorm.startsWith("resolucao")) return ORIGINS.RESOLUCOES;

  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    if (pathname.includes("/portaria-conjunta/")) return ORIGINS.CONJUNTAS;
    if (pathname.includes("/portaria-cre/")) return ORIGINS.CRE;
    if (pathname.includes("/provimento-cre/") || pathname.includes("/provimento/")) return ORIGINS.PROVIMENTOS;
    if (pathname.includes("/resolucao/")) return ORIGINS.RESOLUCOES;
    if (pathname.includes("/portaria/")) return ORIGINS.TRE_CE;
  } catch {
    // fallback abaixo
  }
  return ORIGINS.TRE_CE;
}

export function buildNormFromPageInfo(pageInfo, cachedItems = []) {
  const canonicalUrl = canonicalizeNormUrl(pageInfo?.url);
  if (!canonicalUrl || !isAllowedLegislacaoUrl(canonicalUrl)) return null;

  const isNorm = Boolean(pageInfo?.isNormPage) || isIndividualNormUrl(canonicalUrl);
  if (!isNorm) return null;

  for (const item of cachedItems || []) {
    if (canonicalizeNormUrl(item?.url) === canonicalUrl) {
      return {
        ...item,
        url: canonicalUrl,
        ementa: item.ementa || sanitizeText(pageInfo?.ementa || ""),
      };
    }
  }

  const rawTitle = normalizeNumeroAbbreviation(pageInfo?.normTitle || pageInfo?.pageTitle || "");
  const ementa = sanitizeText(pageInfo?.ementa || "");
  const origin = inferOriginFromCompiladaUrl(canonicalUrl, rawTitle);
  const yearMatch = canonicalUrl.match(/\/(19\d{2}|20\d{2})\//);
  const fallbackYear = yearMatch ? yearMatch[1] : "";
  const parsed = parseNormNumberYear({ titulo: rawTitle, fallbackYear });
  const rotulo =
    parsed.numero || parsed.numeroAno
      ? buildNormLabel({
          origin,
          numero: parsed.numero,
          ano: parsed.ano,
          numeroAno: parsed.numeroAno,
          titulo: rawTitle,
        })
      : rawTitle || "Norma do TRE-CE";

  return attachSearchIndex({
    id: `${origin}:${parsed.numeroAno || rawTitle || canonicalUrl}:${canonicalUrl}`,
    origin,
    numero: parsed.numero,
    ano: parsed.ano,
    numeroAno: parsed.numeroAno,
    numOrdenavel:
      parsed.ano && parsed.numero
        ? `${parsed.ano}/${String(parsed.numero).replace(/\D+/g, "").padStart(8, "0")}`
        : "",
    rotulo,
    titulo: rawTitle,
    ementa,
    situacao: "",
    url: canonicalUrl,
  });
}

export function stripLeadingZeros(raw) {
  const cleaned = sanitizeText(raw);
  if (!cleaned) return "";

  const slashMatch = cleaned.match(/^0*(\d+(?:\.\d{3})*)\s*\/\s*(\d{2,4})$/);
  if (slashMatch) {
    const digits = slashMatch[1].replace(/\./g, "");
    const year = slashMatch[2].length === 2 ? `20${slashMatch[2]}` : slashMatch[2];
    return `${Number.parseInt(digits, 10)}/${year}`;
  }

  const thousandMatch = cleaned.match(/^0*(\d{1,3}(?:\.\d{3})+)$/);
  if (thousandMatch) {
    return String(Number.parseInt(thousandMatch[1].replace(/\./g, ""), 10));
  }

  const numMatch = cleaned.match(/^0*(\d+)([^\d].*)?$/);
  if (numMatch) {
    return `${Number.parseInt(numMatch[1], 10)}${numMatch[2] || ""}`;
  }

  return cleaned;
}

export function parseNormNumberYear(item) {
  const rawNumeroAno = sanitizeText(item?.numeroAno);
  const rawNumero = sanitizeText(item?.numero);
  const rawAno = sanitizeText(item?.ano);
  const rawTitulo = normalizeNumeroAbbreviation(item?.titulo);
  const fallbackYear = sanitizeText(item?.fallbackYear);

  let numero = "";
  let ano = "";

  const fromNumeroAno = rawNumeroAno.match(/0*(\d+(?:\.\d{3})*)\s*\/\s*(\d{2,4})/);
  if (fromNumeroAno) {
    numero = String(Number.parseInt(fromNumeroAno[1].replace(/\./g, ""), 10));
    ano = fromNumeroAno[2].length === 2 ? `20${fromNumeroAno[2]}` : fromNumeroAno[2];
  } else {
    if (rawNumero) {
      numero = stripLeadingZeros(rawNumero);
    }
    if (rawAno) {
      const yMatch = rawAno.match(/(\d{4})/);
      ano = yMatch ? yMatch[1] : rawAno;
    }
  }

  if ((!numero || !ano) && rawTitulo) {
    const withSlash = rawTitulo.match(/n\.?\s*[º°o.]?\s*0*(\d+(?:\.\d{3})*)\s*\/\s*(\d{4})/i);
    if (withSlash) {
      if (!numero) numero = String(Number.parseInt(withSlash[1].replace(/\./g, ""), 10));
      if (!ano) ano = withSlash[2];
    } else {
      const numOnly = rawTitulo.match(/n\.?\s*[º°o.]?\s*0*(\d+(?:\.\d{3})*)\b/i);
      if (numOnly && !numero) {
        numero = String(Number.parseInt(numOnly[1].replace(/\./g, ""), 10));
      }
      if (!ano) {
        const yearInDate = rawTitulo.match(/\bde\s+(\d{4})\b/i);
        if (yearInDate) {
          ano = yearInDate[1];
        }
      }
    }
  }

  if (!ano && /^\d{4}$/.test(fallbackYear)) {
    ano = fallbackYear;
  }

  const numeroAno = numero && ano ? `${numero}/${ano}` : stripLeadingZeros(rawNumeroAno);
  return { numero, ano, numeroAno };
}

export function formatNumberWithThousands(rawNumber) {
  const cleaned = stripLeadingZeros(rawNumber);
  if (!cleaned) return "";
  const match = cleaned.match(/^(\d+)(.*)$/);
  if (!match) return cleaned;
  const formattedDigits = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedDigits}${match[2] || ""}`;
}

export function buildNormLabel(item) {
  const origin = item?.origin || ORIGINS.TRE_CE;
  const meta = ORIGIN_META[origin] || ORIGIN_META[ORIGINS.TRE_CE];
  const { numero, ano, numeroAno } = parseNormNumberYear(item);
  const titulo = normalizeNumeroAbbreviation(item?.titulo);

  if (numero && ano) {
    return `${meta.prefix} nº ${formatNumberWithThousands(numero)}/${ano}`;
  }
  if (numero) {
    return `${meta.prefix} nº ${formatNumberWithThousands(numero)}`;
  }
  if (numeroAno) {
    return `${meta.prefix} nº ${numeroAno}`;
  }
  if (titulo) {
    return titulo;
  }
  return meta.prefix;
}

export function buildLinkPayload(item) {
  const safeUrl = sanitizeHttpsUrl(item?.url);
  const safeLabel = normalizeNumeroAbbreviation(item?.rotulo);
  if (!safeUrl || !safeLabel) return null;

  return {
    html: `<a href="${escapeHtml(safeUrl)}">${escapeHtml(safeLabel)}</a>`,
    text: `${safeLabel} (${safeUrl})`,
  };
}

export function extractYearsFromQuery(query) {
  const matches = String(query || "").match(/\b(19\d{2}|20\d{2})\b/g);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

export function extractSortKeys(item) {
  if (item?.numOrdenavel) {
    const m = String(item.numOrdenavel).match(/^(\d{4})\s*\/\s*0*(\d+)$/);
    if (m) {
      return {
        yearNum: Number.parseInt(m[1], 10),
        numNum: Number.parseInt(m[2], 10),
      };
    }
  }

  const parsed = parseNormNumberYear(item);
  const yearNum = Number.parseInt(parsed.ano || "", 10);
  const numNum = Number.parseInt(String(parsed.numero || "").replace(/\D+/g, ""), 10);

  return {
    yearNum: Number.isFinite(yearNum) ? yearNum : 0,
    numNum: Number.isFinite(numNum) ? numNum : 0,
  };
}

export function compareNormsDesc(a, b) {
  const ka = extractSortKeys(a);
  const kb = extractSortKeys(b);
  if (kb.yearNum !== ka.yearNum) return kb.yearNum - ka.yearNum;
  if (kb.numNum !== ka.numNum) return kb.numNum - ka.numNum;
  return (a.rotulo || "").localeCompare(b.rotulo || "", "pt-BR");
}

export function attachSearchIndex(norm) {
  const parsed = parseNormNumberYear(norm);
  const numeroNorm = normalizeText(parsed.numero);
  const numeroFormattedNorm = normalizeText(formatNumberWithThousands(parsed.numero));
  const anoNorm = normalizeText(parsed.ano);
  const numeroAnoNorm = normalizeText(parsed.numeroAno);
  const numeroAnoFormattedNorm =
    numeroFormattedNorm && anoNorm ? `${numeroFormattedNorm}/${anoNorm}` : numeroAnoNorm;
  const rotuloNorm = normalizeText(norm.rotulo);
  const tituloNorm = normalizeText(norm.titulo);
  const ementaNorm = normalizeText(norm.ementa);
  const aliases =
    norm.origin === ORIGINS.CRE || norm.origin === ORIGINS.PROVIMENTOS
      ? "cre-ce cre/ce cre"
      : norm.origin === ORIGINS.TRE_CE || norm.origin === ORIGINS.RESOLUCOES
        ? "tre-ce tre/ce tre"
        : "conjunta tre-ce/cre-ce";

  return {
    ...norm,
    _idx: {
      numero: numeroNorm,
      ano: anoNorm,
      numeroAno: numeroAnoNorm,
      rotulo: rotuloNorm,
      titulo: tituloNorm,
      ementa: ementaNorm,
      haystack: `${numeroAnoNorm} ${numeroAnoFormattedNorm} ${numeroNorm} ${numeroFormattedNorm} ${anoNorm} ${rotuloNorm} ${tituloNorm} ${ementaNorm} ${aliases}`.trim(),
    },
  };
}

export function tokenizeSearchQuery(query) {
  const corrected = normalizeNumeroAbbreviation(query);
  const qNorm = normalizeText(corrected)
    .replace(/[(),;:!?[\]"]/g, " ")
    .replace(/\bcre\/ce\b/g, "cre-ce")
    .replace(/\btre\/ce\b/g, "tre-ce")
    .replace(/\bn\.?\s*[º°o]\.?/g, " ")
    .replace(/\bn\.(?=\s*\d)/g, " ")
    .replace(/\bnumero\b/g, " ");

  const rawTokens = qNorm
    .split(/\s+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .map((t) => stripLeadingZeros(t))
    .filter(Boolean);

  const stopWords = new Set(["de", "do", "da", "dos", "das", "e", "a", "o", "em", "no", "na"]);
  const filtered = rawTokens.filter((t) => !stopWords.has(t));
  return filtered.length > 0 ? filtered : rawTokens;
}

export function matchSpecialRegulations(rawQuery, origin = ORIGINS.ALL) {
  if (origin && origin !== ORIGINS.ALL && origin !== ORIGINS.RESOLUCOES) {
    return [];
  }

  const trimmedQuery = normalizeNumeroAbbreviation(rawQuery);
  const qNorm = normalizeText(trimmedQuery);
  if (!qNorm || qNorm.length < 3) return [];

  const qTokens = tokenizeSearchQuery(trimmedQuery);
  if (qTokens.length === 0) return [];

  const matches = [];
  for (const reg of SPECIAL_REGULATIONS) {
    const phraseNorm = reg.matchPhrase;
    const phraseTokens = tokenizeSearchQuery(reg.canonicalName);

    const exactOrContainsPhrase =
      qNorm === phraseNorm || qNorm.includes(phraseNorm);
    const allQueryTokensInPhrase =
      qTokens.length > 0 && qTokens.every((t) => phraseNorm.includes(t));
    const allPhraseTokensInQuery =
      phraseTokens.every((t) => qNorm.includes(t));

    if (!exactOrContainsPhrase && !allQueryTokensInPhrase && !allPhraseTokensInQuery) {
      continue;
    }

    const preserveUserText = exactOrContainsPhrase || allPhraseTokensInQuery;
    const rotulo = preserveUserText ? trimmedQuery : reg.canonicalName;

    matches.push({
      score: exactOrContainsPhrase ? 2000 : allPhraseTokensInQuery ? 1800 : 1400,
      item: {
        id: reg.id,
        origin: ORIGINS.RESOLUCOES,
        numero: reg.numero,
        ano: reg.ano,
        numeroAno: reg.numeroAno,
        rotulo,
        titulo: reg.resolutionRef,
        ementa: reg.ementa,
        situacao: "",
        url: reg.url,
        isSpecial: true,
        specialRef: reg.resolutionRef,
      },
    });
  }

  return matches;
}

export function searchNorms(items, { query = "", origin = ORIGINS.ALL, limit = 100 } = {}) {
  const byOrigin =
    origin && origin !== ORIGINS.ALL
      ? items.filter((item) => item.origin === origin)
      : items;

  const qNorm = normalizeText(query);
  if (!qNorm) {
    const sorted = [...byOrigin].sort(compareNormsDesc);
    return {
      total: sorted.length,
      items: sorted.slice(0, limit),
    };
  }

  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) {
    const sorted = [...byOrigin].sort(compareNormsDesc);
    return { total: sorted.length, items: sorted.slice(0, limit) };
  }

  const qCompact = tokens.join(" ");
  const scored = [...matchSpecialRegulations(query, origin)];

  for (const rawItem of byOrigin) {
    const item = rawItem._idx ? rawItem : attachSearchIndex(rawItem);
    const idx = item._idx;

    let allMatch = true;
    for (const tok of tokens) {
      if (!idx.haystack.includes(tok)) {
        allMatch = false;
        break;
      }
    }
    if (!allMatch) continue;

    let score = 0;
    if (idx.numeroAno && idx.numeroAno === qCompact) score += 1000;
    else if (idx.numeroAno && tokens.includes(idx.numeroAno)) score += 850;
    else if (idx.numeroAno && idx.numeroAno.includes(qCompact)) score += 600;

    if (idx.numero && idx.numero === qCompact) score += 500;
    if (idx.rotulo.includes(qCompact)) score += 450;
    if (idx.titulo.includes(qCompact)) score += 250;
    if (idx.ementa.includes(qCompact)) score += 120;

    for (const tok of tokens) {
      if (idx.numeroAno === tok || idx.numero === tok) score += 180;
      else if (idx.ano === tok) score += 90;
      else if (idx.rotulo.includes(tok)) score += 75;
      else if (idx.titulo.includes(tok)) score += 55;
      else if (idx.ementa.includes(tok)) score += 30;
    }

    scored.push({ item, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return compareNormsDesc(a.item, b.item);
  });

  return {
    total: scored.length,
    items: scored.slice(0, limit).map((entry) => entry.item),
  };
}

export function formatSyncDate(timestamp) {
  if (!timestamp) return "Nunca sincronizado";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "Data indisponível";

  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}
