import {
  FALLBACK_MC_VERSIONS,
  type LoaderVersionEntry,
  type McVersionCatalog,
} from '../../packages/core/versions.ts';
import type { ModLoader } from '../../packages/core/schemas.ts';

const CACHE_KEY = 'modx:version_catalog:v1';
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

let memoryCatalog: McVersionCatalog | null = null;
let inflightCatalog: Promise<McVersionCatalog> | null = null;

function loadCachedCatalog(): McVersionCatalog | null {
  if (memoryCatalog) return memoryCatalog;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as McVersionCatalog;
    if (Array.isArray(parsed.versions) && parsed.versions.length > 0) {
      memoryCatalog = parsed;
      return parsed;
    }
  } catch {
    // ignore invalid cache
  }
  return null;
}

function saveCachedCatalog(catalog: McVersionCatalog) {
  memoryCatalog = catalog;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(catalog));
  } catch {
    // ignore quota errors
  }
}

export async function fetchMinecraftVersionCatalog(force = false): Promise<McVersionCatalog> {
  const cached = loadCachedCatalog();
  if (!force && cached && !cached.staleFallback) {
    const age = Date.now() - Date.parse(cached.fetchedAt);
    if (Number.isFinite(age) && age < CACHE_TTL_MS) {
      return cached;
    }
  }
  if (inflightCatalog) return inflightCatalog;

  inflightCatalog = (async () => {
    try {
      const res = await fetch('/api/versions/minecraft');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as McVersionCatalog;
      if (Array.isArray(data.versions) && data.versions.length > 0) {
        if (!data.staleFallback) saveCachedCatalog(data);
        return data;
      }
    } catch {
      // fall through to cached/static fallback
    } finally {
      inflightCatalog = null;
    }
    if (cached) {
      return { ...cached, staleFallback: true };
    }
    return {
      versions: FALLBACK_MC_VERSIONS,
      fetchedAt: new Date().toISOString(),
      staleFallback: true,
      sources: { mojang: false, modrinth: false, curseforge: false },
    };
  })();

  return inflightCatalog;
}

export function getInitialVersionCatalog(): McVersionCatalog {
  return (
    loadCachedCatalog() ?? {
      versions: FALLBACK_MC_VERSIONS,
      fetchedAt: new Date().toISOString(),
      staleFallback: true,
      sources: { mojang: false, modrinth: false, curseforge: false },
    }
  );
}

const loaderCache = new Map<string, { expiresAt: number; entries: LoaderVersionEntry[] }>();

export async function fetchLoaderVersions(
  loader: ModLoader,
  mcVersion: string
): Promise<LoaderVersionEntry[]> {
  if (!mcVersion || mcVersion === 'all' || mcVersion === 'auto') return [];
  const key = `${loader}:${mcVersion}`;
  const cached = loaderCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.entries;
  try {
    const res = await fetch(
      `/api/versions/loaders/${encodeURIComponent(loader)}?mcVersion=${encodeURIComponent(mcVersion)}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { versions?: LoaderVersionEntry[] };
    const entries = Array.isArray(data.versions) ? data.versions : [];
    loaderCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, entries });
    return entries;
  } catch {
    return [];
  }
}
