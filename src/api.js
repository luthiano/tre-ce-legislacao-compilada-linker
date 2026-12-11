/**
 * Cliente da API pública do TRE-CE (API de Documentos TRE-CE v1.3.9).
 *
 * Endpoints oficiais validados em /tre/api/get-docs/openapi.json:
 * - Portarias:
 *     GET /v1/portarias/anos
 *     GET /v1/portarias/{tipo}/{ano}  (tipo ∈ { "tre-ce", "cre", "conjuntas" })
 * - Resoluções do TRE-CE:
 *     GET /v1/resolucoes/anos
 *     GET /v1/resolucoes/{ano}
 * - Provimentos da CRE-CE:
 *     GET /v1/provimentos/anos
 *     GET /v1/provimentos/{ano}
 */

import {
  ORIGINS,
  attachSearchIndex,
  buildNormLabel,
  compareNormsDesc,
  parseNormNumberYear,
  sanitizeHttpsUrl,
  sanitizeText,
} from "./utils.js";

export const API_BASE_URL = "https://apps.tre-ce.jus.br/tre/api/get-docs";
export const REQUEST_TIMEOUT_MS = 9000;

export const YEAR_GROUPS = {
  PORTARIAS: "portarias",
  RESOLUCOES: "resolucoes",
  PROVIMENTOS: "provimentos",
};

export const PORTARIA_ORIGINS = [ORIGINS.TRE_CE, ORIGINS.CRE, ORIGINS.CONJUNTAS];

export const DEFAULT_RECENT_COUNTS = {
  [YEAR_GROUPS.PORTARIAS]: 3,
  [YEAR_GROUPS.RESOLUCOES]: 5,
  [YEAR_GROUPS.PROVIMENTOS]: 5,
};

export function buildYearsUrl(group) {
  return `${API_BASE_URL}/v1/${encodeURIComponent(group)}/anos`;
}

export function buildOriginYearUrl(origin, year) {
  const y = encodeURIComponent(year);
  if (origin === ORIGINS.RESOLUCOES) {
    return `${API_BASE_URL}/v1/resolucoes/${y}`;
  }
  if (origin === ORIGINS.PROVIMENTOS) {
    return `${API_BASE_URL}/v1/provimentos/${y}`;
  }
  return `${API_BASE_URL}/v1/portarias/${encodeURIComponent(origin)}/${y}`;
}

export function originsForGroup(group) {
  if (group === YEAR_GROUPS.RESOLUCOES) return [ORIGINS.RESOLUCOES];
  if (group === YEAR_GROUPS.PROVIMENTOS) return [ORIGINS.PROVIMENTOS];
  return PORTARIA_ORIGINS;
}

export async function fetchJsonWithTimeout(
  url,
  { timeoutMs = REQUEST_TIMEOUT_MS, fetchImpl = globalThis.fetch } = {}
) {
  if (typeof fetchImpl !== "function") {
    throw new Error("Fetch indisponível neste ambiente.");
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      const error = new Error(`HTTP ${response.status} ao consultar ${url}`);
      error.status = response.status;
      throw error;
    }

    return await response.json();
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error(`Tempo limite esgotado (${Math.round(timeoutMs / 1000)}s).`);
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}

export function extractRecordsList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    for (const key of ["dados", "items", "data", "results", "docs", "portarias"]) {
      if (Array.isArray(payload[key])) {
        return payload[key];
      }
    }
  }
  return [];
}

export function normalizeApiRecord(raw, origin, options = {}) {
  const { index = 0, fallbackYear = "" } =
    typeof options === "number" ? { index: options } : options || {};

  if (!raw || typeof raw !== "object") return null;

  const candidateUrl = raw.url ?? raw.link ?? raw.href;
  const safeUrl = sanitizeHttpsUrl(candidateUrl);
  if (!safeUrl) return null;

  const rawTitulo = sanitizeText(raw.titulo ?? "");
  const rawEmenta = sanitizeText(raw.ementa ?? raw.descricao ?? "");
  const rawNumeroAno = sanitizeText(raw.numeroAno ?? "");
  const rawNumero = sanitizeText(raw.numero ?? "");
  const rawAno = sanitizeText(raw.ano ?? "");
  const rawNumOrdenavel = sanitizeText(raw.numOrdenavel ?? "");
  const rawSituacao = sanitizeText(raw.situacao ?? "");

  const parsed = parseNormNumberYear({
    numeroAno: rawNumeroAno,
    numero: rawNumero,
    ano: rawAno,
    titulo: rawTitulo,
    fallbackYear,
  });

  const numOrdenavel =
    rawNumOrdenavel ||
    (parsed.ano && parsed.numero && /^\d+$/.test(parsed.numero)
      ? `${parsed.ano}/${parsed.numero.padStart(8, "0")}`
      : "");

  const rotulo = buildNormLabel({
    origin,
    numeroAno: parsed.numeroAno,
    numero: parsed.numero,
    ano: parsed.ano,
    titulo: rawTitulo,
    fallbackYear,
  });

  const idBase = numOrdenavel || parsed.numeroAno || rawTitulo || String(index);
  const id = `${origin}:${idBase}:${safeUrl}`;

  return attachSearchIndex({
    id,
    origin,
    numero: parsed.numero,
    ano: parsed.ano,
    numeroAno: parsed.numeroAno,
    numOrdenavel,
    rotulo,
    titulo: rawTitulo,
    ementa: rawEmenta,
    situacao: rawSituacao,
    url: safeUrl,
  });
}

export async function fetchGroupYears(
  group,
  { timeoutMs = REQUEST_TIMEOUT_MS, fetchImpl = globalThis.fetch } = {}
) {
  const payload = await fetchJsonWithTimeout(buildYearsUrl(group), { timeoutMs, fetchImpl });
  const rawYears = Array.isArray(payload?.anos) ? payload.anos : [];
  const valid = rawYears.map((y) => sanitizeText(y)).filter((y) => /^\d{4}$/.test(y));
  const yearSet = new Set(valid);

  if (valid.length > 0) {
    const maxListed = Math.max(...valid.map((y) => Number.parseInt(y, 10)));
    const currentYear = new Date().getFullYear();
    for (let y = maxListed + 1; y <= currentYear; y += 1) {
      yearSet.add(String(y));
    }
  }

  return Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
}

export async function fetchAllAvailableYears({
  timeoutMs = REQUEST_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
} = {}) {
  const groups = [YEAR_GROUPS.PORTARIAS, YEAR_GROUPS.RESOLUCOES, YEAR_GROUPS.PROVIMENTOS];
  const settled = await Promise.allSettled(
    groups.map((g) => fetchGroupYears(g, { timeoutMs, fetchImpl }))
  );

  const byGroup = {
    [YEAR_GROUPS.PORTARIAS]: [],
    [YEAR_GROUPS.RESOLUCOES]: [],
    [YEAR_GROUPS.PROVIMENTOS]: [],
  };
  let anySuccess = false;
  let firstError = null;

  settled.forEach((res, idx) => {
    const g = groups[idx];
    if (res.status === "fulfilled") {
      byGroup[g] = res.value;
      if (res.value.length > 0) anySuccess = true;
    } else if (!firstError) {
      firstError = res.reason;
    }
  });

  if (!anySuccess) {
    throw firstError || new Error("A API pública do TRE-CE não retornou anos disponíveis.");
  }

  return byGroup;
}

async function runWithConcurrency(tasks, worker, concurrency = 5) {
  const results = new Array(tasks.length);
  let cursor = 0;

  async function next() {
    while (cursor < tasks.length) {
      const idx = cursor;
      cursor += 1;
      try {
        const value = await worker(tasks[idx]);
        results[idx] = { status: "fulfilled", value };
      } catch (reason) {
        results[idx] = { status: "rejected", reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => next());
  await Promise.all(workers);
  return results;
}

export async function fetchNormsByGroupYears(
  groupYearsPlan,
  { timeoutMs = REQUEST_TIMEOUT_MS, fetchImpl = globalThis.fetch, concurrency = 5, onProgress } = {}
) {
  const jobs = [];
  for (const [group, years] of Object.entries(groupYearsPlan || {})) {
    const origins = originsForGroup(group);
    const cleanYears = Array.from(
      new Set((years || []).map((y) => sanitizeText(y)).filter((y) => /^\d{4}$/.test(y)))
    );
    for (const year of cleanYears) {
      for (const origin of origins) {
        jobs.push({ group, origin, year });
      }
    }
  }

  if (jobs.length === 0) {
    return {
      items: [],
      loadedYearsByGroup: {
        [YEAR_GROUPS.PORTARIAS]: [],
        [YEAR_GROUPS.RESOLUCOES]: [],
        [YEAR_GROUPS.PROVIMENTOS]: [],
      },
      failedRequests: [],
    };
  }

  let completed = 0;
  const settled = await runWithConcurrency(
    jobs,
    async ({ group, origin, year }) => {
      const url = buildOriginYearUrl(origin, year);
      try {
        const payload = await fetchJsonWithTimeout(url, { timeoutMs, fetchImpl });
        const rawList = extractRecordsList(payload);
        const normalized = [];
        for (let i = 0; i < rawList.length; i += 1) {
          const record = normalizeApiRecord(rawList[i], origin, { index: i, fallbackYear: year });
          if (record) normalized.push(record);
        }
        return { group, origin, year, items: normalized };
      } catch (err) {
        if (err && err.status === 404) {
          return { group, origin, year, items: [] };
        }
        throw err;
      } finally {
        completed += 1;
        if (typeof onProgress === "function") {
          onProgress({ completed, total: jobs.length, year, group });
        }
      }
    },
    concurrency
  );

  const items = [];
  const failedRequests = [];
  const successByGroupYear = {
    [YEAR_GROUPS.PORTARIAS]: new Set(),
    [YEAR_GROUPS.RESOLUCOES]: new Set(),
    [YEAR_GROUPS.PROVIMENTOS]: new Set(),
  };

  settled.forEach((res, idx) => {
    const job = jobs[idx];
    if (res.status === "fulfilled") {
      items.push(...res.value.items);
      successByGroupYear[job.group].add(job.year);
    } else {
      failedRequests.push({
        group: job.group,
        origin: job.origin,
        year: job.year,
        message: res.reason?.message || `Falha em ${job.origin}/${job.year}`,
      });
    }
  });

  if (failedRequests.length === jobs.length) {
    throw new Error(
      failedRequests[0]?.message ||
        "A API pública do TRE-CE não respondeu dentro do tempo limite."
    );
  }

  const seen = new Set();
  const deduped = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
  }
  deduped.sort(compareNormsDesc);

  const loadedYearsByGroup = {
    [YEAR_GROUPS.PORTARIAS]: Array.from(successByGroupYear[YEAR_GROUPS.PORTARIAS]).sort(
      (a, b) => Number(b) - Number(a)
    ),
    [YEAR_GROUPS.RESOLUCOES]: Array.from(successByGroupYear[YEAR_GROUPS.RESOLUCOES]).sort(
      (a, b) => Number(b) - Number(a)
    ),
    [YEAR_GROUPS.PROVIMENTOS]: Array.from(successByGroupYear[YEAR_GROUPS.PROVIMENTOS]).sort(
      (a, b) => Number(b) - Number(a)
    ),
  };

  return {
    items: deduped,
    loadedYearsByGroup,
    failedRequests,
  };
}

export async function fetchRecentNorms({
  recentCounts = DEFAULT_RECENT_COUNTS,
  timeoutMs = REQUEST_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  onProgress,
} = {}) {
  const availableYearsByGroup = await fetchAllAvailableYears({ timeoutMs, fetchImpl });
  const plan = {
    [YEAR_GROUPS.PORTARIAS]: availableYearsByGroup[YEAR_GROUPS.PORTARIAS].slice(
      0,
      recentCounts[YEAR_GROUPS.PORTARIAS] ?? DEFAULT_RECENT_COUNTS[YEAR_GROUPS.PORTARIAS]
    ),
    [YEAR_GROUPS.RESOLUCOES]: availableYearsByGroup[YEAR_GROUPS.RESOLUCOES].slice(
      0,
      recentCounts[YEAR_GROUPS.RESOLUCOES] ?? DEFAULT_RECENT_COUNTS[YEAR_GROUPS.RESOLUCOES]
    ),
    [YEAR_GROUPS.PROVIMENTOS]: availableYearsByGroup[YEAR_GROUPS.PROVIMENTOS].slice(
      0,
      recentCounts[YEAR_GROUPS.PROVIMENTOS] ?? DEFAULT_RECENT_COUNTS[YEAR_GROUPS.PROVIMENTOS]
    ),
  };

  const result = await fetchNormsByGroupYears(plan, {
    timeoutMs,
    fetchImpl,
    concurrency: 5,
    onProgress,
  });

  return {
    items: result.items,
    availableYearsByGroup,
    loadedYearsByGroup: result.loadedYearsByGroup,
    failedRequests: result.failedRequests,
    fetchedAt: Date.now(),
  };
}

export function mergeNorms(baseItems, incomingItems) {
  const map = new Map();
  for (const item of baseItems || []) {
    map.set(item.id, item);
  }
  for (const item of incomingItems || []) {
    map.set(item.id, item);
  }
  const merged = Array.from(map.values());
  merged.sort(compareNormsDesc);
  return merged;
}
