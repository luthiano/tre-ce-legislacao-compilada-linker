/**
 * Camada de cache local em chrome.storage.local (TTL padrão de 24h, versão 4).
 * Armazena Portarias, Resoluções e Provimentos de forma compacta com rastreamento de anos por grupo.
 */

import { attachSearchIndex, buildNormLabel, parseNormNumberYear } from "./utils.js";

export const CACHE_STORAGE_KEY = "tre_ce_normas_cache_v4";
export const CACHE_SCHEMA_VERSION = 4;
export const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

function getStorage(storageOverride) {
  if (storageOverride) return storageOverride;
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    return chrome.storage.local;
  }
  return null;
}

function emptyYearsMap() {
  return { portarias: [], resolucoes: [], provimentos: [] };
}

function normalizeYearsMap(raw) {
  const base = emptyYearsMap();
  if (!raw || typeof raw !== "object") return base;
  for (const key of Object.keys(base)) {
    if (Array.isArray(raw[key])) {
      base[key] = Array.from(new Set(raw[key])).sort((a, b) => Number(b) - Number(a));
    }
  }
  return base;
}

export function packRecord(item) {
  const packed = {
    o: item.origin,
    na: item.numeroAno || "",
    no: item.numOrdenavel || "",
    r: item.rotulo || "",
    e: item.ementa || "",
    u: item.url,
  };
  if (item.situacao) packed.s = item.situacao;
  if (item.titulo && item.titulo !== item.rotulo) packed.t = item.titulo;
  return packed;
}

export function unpackRecord(packed, index = 0) {
  const origin = packed.o;
  const numeroAno = packed.na || "";
  const numOrdenavel = packed.no || "";
  const titulo = packed.t || "";
  const ementa = packed.e || "";
  const situacao = packed.s || "";
  const url = packed.u;

  const parsed = parseNormNumberYear({ numeroAno, titulo });
  const rotulo =
    packed.r ||
    buildNormLabel({
      origin,
      numeroAno: parsed.numeroAno,
      numero: parsed.numero,
      ano: parsed.ano,
      titulo,
    });

  const idBase = numOrdenavel || parsed.numeroAno || titulo || String(index);
  return attachSearchIndex({
    id: `${origin}:${idBase}:${url}`,
    origin,
    numero: parsed.numero,
    ano: parsed.ano,
    numeroAno: parsed.numeroAno,
    numOrdenavel,
    rotulo,
    titulo,
    ementa,
    situacao,
    url,
  });
}

export async function readCache(storageOverride) {
  const storage = getStorage(storageOverride);
  if (!storage) return null;

  try {
    const data = await storage.get(CACHE_STORAGE_KEY);
    const entry = data?.[CACHE_STORAGE_KEY];
    if (
      !entry ||
      entry.version !== CACHE_SCHEMA_VERSION ||
      !Array.isArray(entry.items) ||
      typeof entry.updatedAt !== "number"
    ) {
      return null;
    }

    return {
      version: entry.version,
      updatedAt: entry.updatedAt,
      availableYearsByGroup: normalizeYearsMap(entry.availableYearsByGroup),
      loadedYearsByGroup: normalizeYearsMap(entry.loadedYearsByGroup),
      items: entry.items.map((p, idx) => unpackRecord(p, idx)),
    };
  } catch {
    return null;
  }
}

export async function writeCache(
  items,
  {
    updatedAt = Date.now(),
    availableYearsByGroup = emptyYearsMap(),
    loadedYearsByGroup = emptyYearsMap(),
    storage: storageOverride,
  } = {}
) {
  const entry = {
    version: CACHE_SCHEMA_VERSION,
    updatedAt,
    availableYearsByGroup: normalizeYearsMap(availableYearsByGroup),
    loadedYearsByGroup: normalizeYearsMap(loadedYearsByGroup),
    items: (items || []).map(packRecord),
  };

  const storage = getStorage(storageOverride);
  if (storage) {
    await storage.set({ [CACHE_STORAGE_KEY]: entry });
  }
  return entry;
}

export function isCacheFresh(cacheEntry, { ttlMs = DEFAULT_TTL_MS, now = Date.now() } = {}) {
  if (!cacheEntry || typeof cacheEntry.updatedAt !== "number") return false;
  return now - cacheEntry.updatedAt < ttlMs;
}
