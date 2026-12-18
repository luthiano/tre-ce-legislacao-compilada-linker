/**
 * Persistência de normas favoritas (⭐).
 * Usa `chrome.storage.sync` com particionamento seguro abaixo do limite de 8 KB/item
 * e fallback transparente para `chrome.storage.local` quando sync estiver indisponível
 * ou atingir cota.
 */

import {
  ORIGINS,
  attachSearchIndex,
  buildNormLabel,
  canonicalizeNormUrl,
  parseNormNumberYear,
  sanitizeHttpsUrl,
  sanitizeText,
} from "./utils.js";

export const FAVORITES_META_KEY = "tre_ce_favoritas_v1_meta";
export const FAVORITES_CHUNK_PREFIX = "tre_ce_favoritas_v1_c_";
export const FAVORITES_LOCAL_KEY = "tre_ce_favoritas_v1_local";
export const FAVORITES_SCHEMA_VERSION = 1;
export const SYNC_CHUNK_MAX_BYTES = 6000;
export const FAVORITE_EMENTA_MAX_LEN = 220;

function getDefaultStorages() {
  const sync =
    typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync
      ? chrome.storage.sync
      : null;
  const local =
    typeof chrome !== "undefined" && chrome.storage && chrome.storage.local
      ? chrome.storage.local
      : null;
  return { sync, local };
}

function resolveStorages(options = {}) {
  const defaults = getDefaultStorages();
  return {
    sync: options.syncStorage !== undefined ? options.syncStorage : defaults.sync,
    local: options.localStorage !== undefined ? options.localStorage : defaults.local,
  };
}

function byteLength(str) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str).length;
  }
  return str.length * 2;
}

export function getFavoriteKey(item) {
  const canonical = canonicalizeNormUrl(item?.url);
  if (canonical) return canonical;
  return sanitizeText(item?.id);
}

export function packFavorite(item, favoritedAt = Date.now()) {
  const safeUrl = sanitizeHttpsUrl(item?.url);
  if (!safeUrl) return null;

  const origin = item.origin || ORIGINS.TRE_CE;
  const rotulo = sanitizeText(item.rotulo) || buildNormLabel(item);
  const rawEmenta = sanitizeText(item.ementa || "");
  const ementa =
    rawEmenta.length > FAVORITE_EMENTA_MAX_LEN
      ? `${rawEmenta.slice(0, FAVORITE_EMENTA_MAX_LEN - 1).trimEnd()}…`
      : rawEmenta;

  const packed = {
    o: origin,
    na: sanitizeText(item.numeroAno || ""),
    no: sanitizeText(item.numOrdenavel || ""),
    r: rotulo,
    e: ementa,
    u: safeUrl,
    f: typeof item.favoritedAt === "number" ? item.favoritedAt : favoritedAt,
  };

  if (item.situacao) packed.s = sanitizeText(item.situacao);
  if (item.titulo && item.titulo !== rotulo) packed.t = sanitizeText(item.titulo);
  if (item.isSpecial) packed.sp = 1;
  if (item.specialRef) packed.sr = sanitizeText(item.specialRef);
  return packed;
}

export function unpackFavorite(packed, index = 0) {
  if (!packed || typeof packed !== "object") return null;
  const safeUrl = sanitizeHttpsUrl(packed.u);
  if (!safeUrl) return null;

  const origin = packed.o || ORIGINS.TRE_CE;
  const numeroAno = sanitizeText(packed.na || "");
  const numOrdenavel = sanitizeText(packed.no || "");
  const titulo = sanitizeText(packed.t || "");
  const ementa = sanitizeText(packed.e || "");
  const situacao = sanitizeText(packed.s || "");

  const parsed = parseNormNumberYear({ numeroAno, titulo });
  const rotulo =
    sanitizeText(packed.r) ||
    buildNormLabel({
      origin,
      numeroAno: parsed.numeroAno,
      numero: parsed.numero,
      ano: parsed.ano,
      titulo,
    });

  const idBase = numOrdenavel || parsed.numeroAno || titulo || String(index);
  const norm = {
    id: `${origin}:${idBase}:${safeUrl}`,
    origin,
    numero: parsed.numero,
    ano: parsed.ano,
    numeroAno: parsed.numeroAno,
    numOrdenavel,
    rotulo,
    titulo,
    ementa,
    situacao,
    url: safeUrl,
    favoritedAt: typeof packed.f === "number" ? packed.f : 0,
  };

  if (packed.sp) {
    norm.isSpecial = true;
    norm.specialRef = sanitizeText(packed.sr || titulo);
  }

  return attachSearchIndex(norm);
}

export function splitPackedIntoChunks(packedItems, maxChunkBytes = SYNC_CHUNK_MAX_BYTES) {
  const chunks = [];
  let current = [];

  for (const entry of packedItems) {
    const candidate = [...current, entry];
    const size = byteLength(JSON.stringify(candidate));
    if (current.length > 0 && size > maxChunkBytes) {
      chunks.push(current);
      current = [entry];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function dedupeAndSortPacked(packedList) {
  const byKey = new Map();
  for (const item of packedList || []) {
    if (!item || !item.u) continue;
    const key = sanitizeHttpsUrl(item.u);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev || (item.f || 0) >= (prev.f || 0)) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => (b.f || 0) - (a.f || 0));
}

async function readFromSync(syncStorage) {
  if (!syncStorage) return null;
  try {
    const metaResp = await syncStorage.get(FAVORITES_META_KEY);
    const meta = metaResp?.[FAVORITES_META_KEY];
    if (!meta || meta.version !== FAVORITES_SCHEMA_VERSION) {
      return null;
    }

    const chunkCount = Number.isInteger(meta.chunks) && meta.chunks > 0 ? meta.chunks : 0;
    if (chunkCount === 0) {
      return {
        updatedAt: typeof meta.updatedAt === "number" ? meta.updatedAt : 0,
        items: [],
        source: "sync",
      };
    }

    const keys = [];
    for (let i = 0; i < chunkCount; i += 1) {
      keys.push(`${FAVORITES_CHUNK_PREFIX}${i}`);
    }
    const data = await syncStorage.get(keys);
    const packed = [];
    for (const k of keys) {
      if (Array.isArray(data?.[k])) {
        packed.push(...data[k]);
      }
    }

    return {
      updatedAt: typeof meta.updatedAt === "number" ? meta.updatedAt : 0,
      items: dedupeAndSortPacked(packed)
        .map((p, idx) => unpackFavorite(p, idx))
        .filter(Boolean),
      source: "sync",
    };
  } catch {
    return null;
  }
}

async function readFromLocal(localStorage) {
  if (!localStorage) return null;
  try {
    const data = await localStorage.get(FAVORITES_LOCAL_KEY);
    const entry = data?.[FAVORITES_LOCAL_KEY];
    if (!entry || entry.version !== FAVORITES_SCHEMA_VERSION || !Array.isArray(entry.items)) {
      return null;
    }
    return {
      updatedAt: typeof entry.updatedAt === "number" ? entry.updatedAt : 0,
      items: dedupeAndSortPacked(entry.items)
        .map((p, idx) => unpackFavorite(p, idx))
        .filter(Boolean),
      source: "local",
    };
  } catch {
    return null;
  }
}

export async function readFavorites(options = {}) {
  const { sync, local } = resolveStorages(options);
  const [syncData, localData] = await Promise.all([readFromSync(sync), readFromLocal(local)]);

  if (syncData && localData) {
    if (localData.updatedAt > syncData.updatedAt) {
      return localData;
    }
    return syncData;
  }
  if (syncData) return syncData;
  if (localData) return localData;

  return { updatedAt: 0, items: [], source: sync ? "sync" : "local" };
}

export async function writeFavorites(items, options = {}) {
  const { sync, local } = resolveStorages(options);
  const updatedAt = typeof options.updatedAt === "number" ? options.updatedAt : Date.now();
  const maxChunkBytes = options.maxChunkBytes || SYNC_CHUNK_MAX_BYTES;

  const packed = dedupeAndSortPacked(
    (items || []).map((item) => packFavorite(item, item?.favoritedAt || updatedAt)).filter(Boolean)
  );

  let savedToSync = false;
  if (sync) {
    try {
      const prevMetaResp = await sync.get(FAVORITES_META_KEY);
      const prevChunks = Number.isInteger(prevMetaResp?.[FAVORITES_META_KEY]?.chunks)
        ? prevMetaResp[FAVORITES_META_KEY].chunks
        : 0;

      const chunks = splitPackedIntoChunks(packed, maxChunkBytes);
      const payload = {
        [FAVORITES_META_KEY]: {
          version: FAVORITES_SCHEMA_VERSION,
          chunks: chunks.length,
          count: packed.length,
          updatedAt,
        },
      };
      chunks.forEach((chunk, idx) => {
        payload[`${FAVORITES_CHUNK_PREFIX}${idx}`] = chunk;
      });

      await sync.set(payload);

      if (prevChunks > chunks.length && typeof sync.remove === "function") {
        const staleKeys = [];
        for (let i = chunks.length; i < prevChunks; i += 1) {
          staleKeys.push(`${FAVORITES_CHUNK_PREFIX}${i}`);
        }
        if (staleKeys.length > 0) {
          await sync.remove(staleKeys);
        }
      }
      savedToSync = true;
    } catch {
      savedToSync = false;
    }
  }

  let savedToLocal = false;
  if (local) {
    try {
      await local.set({
        [FAVORITES_LOCAL_KEY]: {
          version: FAVORITES_SCHEMA_VERSION,
          updatedAt,
          items: packed,
        },
      });
      savedToLocal = true;
    } catch {
      savedToLocal = false;
    }
  }

  const unpacked = packed.map((p, idx) => unpackFavorite(p, idx)).filter(Boolean);
  return {
    items: unpacked,
    updatedAt,
    storage: savedToSync ? "sync" : savedToLocal ? "local" : "none",
    fallbackUsed: Boolean(sync && !savedToSync && savedToLocal),
  };
}

export function isNormFavorite(favoritesList, item) {
  const targetKey = getFavoriteKey(item);
  if (!targetKey) return false;
  return (favoritesList || []).some((fav) => getFavoriteKey(fav) === targetKey);
}

export async function toggleFavorite(currentFavorites, item, options = {}) {
  const targetKey = getFavoriteKey(item);
  if (!targetKey) {
    return {
      added: false,
      items: currentFavorites || [],
      storage: "none",
      fallbackUsed: false,
    };
  }

  const list = Array.isArray(currentFavorites) ? currentFavorites : [];
  const exists = list.some((fav) => getFavoriteKey(fav) === targetKey);
  const now = typeof options.now === "number" ? options.now : Date.now();

  let nextList;
  if (exists) {
    nextList = list.filter((fav) => getFavoriteKey(fav) !== targetKey);
  } else {
    const newEntry = { ...item, favoritedAt: now };
    nextList = [newEntry, ...list];
  }

  const writeRes = await writeFavorites(nextList, { ...options, updatedAt: now });
  return {
    added: !exists,
    items: writeRes.items,
    storage: writeRes.storage,
    fallbackUsed: writeRes.fallbackUsed,
  };
}

export function hydrateFavorites(favoritesList, allCachedItems) {
  if (!Array.isArray(favoritesList) || favoritesList.length === 0) return [];
  const byUrl = new Map();
  for (const item of allCachedItems || []) {
    const key = getFavoriteKey(item);
    if (key && !byUrl.has(key)) {
      byUrl.set(key, item);
    }
  }

  return favoritesList.map((fav) => {
    const key = getFavoriteKey(fav);
    const full = key ? byUrl.get(key) : null;
    if (!full || fav.isSpecial) return fav;
    return {
      ...full,
      favoritedAt: fav.favoritedAt,
    };
  });
}

export function isFavoritesStorageChange(changes) {
  if (!changes || typeof changes !== "object") return false;
  return Object.keys(changes).some(
    (k) =>
      k === FAVORITES_META_KEY ||
      k === FAVORITES_LOCAL_KEY ||
      k.startsWith(FAVORITES_CHUNK_PREFIX)
  );
}
