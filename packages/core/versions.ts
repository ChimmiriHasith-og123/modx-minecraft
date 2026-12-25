import type { ModLoader } from './schemas.ts';

export type McVersionKind = 'release' | 'pre-release' | 'snapshot' | 'old';

export interface DiscoveredMcVersion {
  id: string;
  kind: McVersionKind;
  releaseDate?: string;
  sources: {
    mojang: boolean;
    modrinth: boolean;
    curseforge: boolean;
  };
  /** True when at least one mod catalog (Modrinth/CurseForge) lists this version */
  modCatalogSupported: boolean;
  major: number;
  minor: number;
  patch: number;
}

export interface McVersionCatalog {
  versions: DiscoveredMcVersion[];
  fetchedAt: string;
  staleFallback: boolean;
  sources: {
    mojang: boolean;
    modrinth: boolean;
    curseforge: boolean;
  };
}

export interface LoaderVersionEntry {
  version: string;
  stable: boolean;
  minecraftVersion?: string;
  source: string;
}

export interface ModrinthGameVersionRaw {
  version: string;
  version_type?: string;
  date?: string;
  major?: boolean;
}

export interface MojangManifestVersionRaw {
  id: string;
  type?: string;
  releaseTime?: string;
  time?: string;
}

const RELEASE_RE = /^(\d+)\.(\d+)(?:\.(\d+))?$/;
const PRE_RE = /^(\d+)\.(\d+)(?:\.(\d+))?-(pre|rc)(\d+)?$/i;
const SNAPSHOT_RE = /^\d{2}w\d{2}[a-z]$/i;

export function parseReleaseTuple(id: string): { major: number; minor: number; patch: number } {
  const m = RELEASE_RE.exec(id) ?? PRE_RE.exec(id);
  if (!m) return { major: 0, minor: 0, patch: 0 };
  return {
    major: Number(m[1]) || 0,
    minor: Number(m[2]) || 0,
    patch: Number(m[3] ?? 0) || 0,
  };
}

export function classifyMinecraftVersion(id: string, upstreamType?: string): McVersionKind {
  const lower = id.toLowerCase();
  const up = upstreamType?.toLowerCase();
  if (up === 'old_beta' || up === 'old_alpha' || /^(b|a|c|inf-|rd-)\d/.test(lower)) {
    return 'old';
  }
  if (PRE_RE.test(id) || lower.includes('pre') || lower.includes('-rc')) {
    return 'pre-release';
  }
  if (SNAPSHOT_RE.test(id) || up === 'snapshot' || lower.includes('snapshot') || lower.includes('experimental')) {
    return 'snapshot';
  }
  if (RELEASE_RE.test(id) || up === 'release') {
    return 'release';
  }
  return 'snapshot';
}

/**
 * Semantic descending comparator for Minecraft versions.
 * Newer releases come first (e.g., 1.21.11 > 1.21.4 > 1.21.1 > 1.21 > 1.20.6 > 1.20.4 > 1.16.5 > 1.7.10).
 * Falls back to releaseDate descending for snapshots/pre-releases.
 */
export function compareMinecraftVersionsDesc(
  a: Pick<DiscoveredMcVersion, 'id' | 'kind' | 'major' | 'minor' | 'patch' | 'releaseDate'>,
  b: Pick<DiscoveredMcVersion, 'id' | 'kind' | 'major' | 'minor' | 'patch' | 'releaseDate'>
): number {
  const hasTupleA = a.major > 0;
  const hasTupleB = b.major > 0;
  if (hasTupleA && hasTupleB) {
    if (a.major !== b.major) return b.major - a.major;
    if (a.minor !== b.minor) return b.minor - a.minor;
    if (a.patch !== b.patch) return b.patch - a.patch;
    // Exact release beats pre-release/rc of the same tuple
    if (a.kind === 'release' && b.kind !== 'release') return -1;
    if (b.kind === 'release' && a.kind !== 'release') return 1;
  }

  const timeA = a.releaseDate ? Date.parse(a.releaseDate) : 0;
  const timeB = b.releaseDate ? Date.parse(b.releaseDate) : 0;
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
    return timeB - timeA;
  }

  if (hasTupleA !== hasTupleB) {
    return a.kind === 'release' ? -1 : b.kind === 'release' ? 1 : 0;
  }

  return b.id.localeCompare(a.id, undefined, { numeric: true, sensitivity: 'base' });
}

export function mergeDiscoveredVersions(input: {
  modrinthVersions?: ModrinthGameVersionRaw[];
  mojangVersions?: MojangManifestVersionRaw[];
  curseForgeVersions?: Array<{ id: string; date?: string }>;
}): McVersionCatalog {
  const map = new Map<string, DiscoveredMcVersion>();

  const upsert = (
    id: string,
    source: 'mojang' | 'modrinth' | 'curseforge',
    upstreamType?: string,
    date?: string
  ) => {
    const clean = id.trim();
    if (!clean) return;
    const existing = map.get(clean);
    if (existing) {
      existing.sources[source] = true;
      existing.modCatalogSupported = existing.sources.modrinth || existing.sources.curseforge;
      if (!existing.releaseDate && date) existing.releaseDate = date;
      if (existing.kind === 'snapshot' && upstreamType === 'release' && RELEASE_RE.test(clean)) {
        existing.kind = 'release';
      }
      return;
    }
    const tuple = parseReleaseTuple(clean);
    const sources = {
      mojang: source === 'mojang',
      modrinth: source === 'modrinth',
      curseforge: source === 'curseforge',
    };
    map.set(clean, {
      id: clean,
      kind: classifyMinecraftVersion(clean, upstreamType),
      releaseDate: date,
      sources,
      modCatalogSupported: sources.modrinth || sources.curseforge,
      ...tuple,
    });
  };

  for (const v of input.modrinthVersions ?? []) {
    upsert(v.version, 'modrinth', v.version_type, v.date);
  }
  for (const v of input.mojangVersions ?? []) {
    upsert(v.id, 'mojang', v.type, v.releaseTime ?? v.time);
  }
  for (const v of input.curseForgeVersions ?? []) {
    upsert(v.id, 'curseforge', undefined, v.date);
  }

  const versions = Array.from(map.values()).sort(compareMinecraftVersionsDesc);
  const hasReal = versions.length > 0;
  return {
    versions: hasReal ? versions : FALLBACK_MC_VERSIONS,
    fetchedAt: new Date().toISOString(),
    staleFallback: !hasReal,
    sources: {
      mojang: (input.mojangVersions?.length ?? 0) > 0,
      modrinth: (input.modrinthVersions?.length ?? 0) > 0,
      curseforge: (input.curseForgeVersions?.length ?? 0) > 0,
    },
  };
}

export const FALLBACK_MC_VERSIONS: DiscoveredMcVersion[] = [
  '1.21.5',
  '1.21.4',
  '1.21.3',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.2',
  '1.20.1',
  '1.19.4',
  '1.19.2',
  '1.18.2',
  '1.17.1',
  '1.16.5',
  '1.12.2',
  '1.8.9',
  '1.7.10',
].map((id) => ({
  id,
  kind: 'release' as McVersionKind,
  sources: { mojang: true, modrinth: true, curseforge: false },
  modCatalogSupported: true,
  ...parseReleaseTuple(id),
}));

export function filterDiscoveredVersions(
  versions: DiscoveredMcVersion[],
  options: {
    query?: string;
    includeSnapshots?: boolean;
    includePreReleases?: boolean;
    includeOld?: boolean;
    ensureVersion?: string;
  } = {}
): DiscoveredMcVersion[] {
  const q = options.query?.trim().toLowerCase() ?? '';
  const filtered = versions.filter((v) => {
    if (v.id === options.ensureVersion) return true;
    if (q && !v.id.toLowerCase().includes(q)) return false;
    if (v.kind === 'release') return true;
    if (v.kind === 'snapshot') return Boolean(options.includeSnapshots);
    if (v.kind === 'pre-release') return Boolean(options.includePreReleases);
    if (v.kind === 'old') return Boolean(options.includeOld);
    return false;
  });

  // Always preserve an explicitly selected/existing project version even if offline/custom
  if (
    options.ensureVersion &&
    options.ensureVersion !== 'all' &&
    options.ensureVersion !== 'auto' &&
    !filtered.some((v) => v.id === options.ensureVersion)
  ) {
    const tuple = parseReleaseTuple(options.ensureVersion);
    filtered.unshift({
      id: options.ensureVersion,
      kind: classifyMinecraftVersion(options.ensureVersion),
      sources: { mojang: false, modrinth: false, curseforge: false },
      modCatalogSupported: false,
      ...tuple,
    });
  }
  return filtered;
}

export function extractForgeVersionsForMc(
  promotionsSlim: { promos?: Record<string, string> },
  mcVersion: string
): LoaderVersionEntry[] {
  const promos = promotionsSlim?.promos ?? {};
  const out: LoaderVersionEntry[] = [];
  const rec = promos[`${mcVersion}-recommended`];
  const lat = promos[`${mcVersion}-latest`];
  if (rec) {
    out.push({ version: rec, stable: true, minecraftVersion: mcVersion, source: 'files.minecraftforge.net' });
  }
  if (lat && lat !== rec) {
    out.push({ version: lat, stable: false, minecraftVersion: mcVersion, source: 'files.minecraftforge.net' });
  }
  return out;
}

export function extractNeoForgeVersionsForMc(
  allVersions: string[],
  mcVersion: string
): LoaderVersionEntry[] {
  const parts = mcVersion.split('.');
  if (parts.length < 2) return [];
  const majorMinorPrefix = `${parts[1]}.${parts[2] ?? '0'}.`;
  return allVersions
    .filter((v) => v.startsWith(majorMinorPrefix))
    .reverse()
    .slice(0, 20)
    .map((v) => ({
      version: v,
      stable: !v.includes('-beta') && !v.includes('-alpha'),
      minecraftVersion: mcVersion,
      source: 'maven.neoforged.net',
    }));
}

export function getLoaderDisplayName(loader: ModLoader): string {
  switch (loader) {
    case 'fabric':
      return 'Fabric';
    case 'neoforge':
      return 'NeoForge';
    case 'forge':
      return 'Forge';
    case 'quilt':
      return 'Quilt';
  }
}
