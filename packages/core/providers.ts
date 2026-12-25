import type {
  EnvSupport,
  ModDependency,
  ModProjectDetail,
  ModProjectSummary,
  ModVersion,
  ProjectType,
  ReleaseType,
} from './schemas.ts';

export const CURSEFORGE_GAME_ID_MINECRAFT = 432;

// Official CurseForge class IDs under Minecraft (gameId 432)
export const CURSEFORGE_CLASS_IDS: Record<string, number> = {
  mod: 6,
  modpack: 4471,
  resourcepack: 12,
  shader: 6552,
  datapack: 6945,
};

// Official CurseForge ModLoaderType enum values
export function mapCurseForgeLoader(id?: number | string | null): string | null {
  if (typeof id === 'string') {
    const lower = id.toLowerCase();
    if (lower === 'forge' || lower === 'fabric' || lower === 'quilt' || lower === 'neoforge') {
      return lower;
    }
    return null;
  }
  switch (id) {
    case 1:
      return 'forge';
    case 4:
      return 'fabric';
    case 5:
      return 'quilt';
    case 6:
      return 'neoforge';
    default:
      return null;
  }
}

export function mapLoaderToCurseForgeId(loader?: string): number | undefined {
  switch (loader?.toLowerCase()) {
    case 'forge':
      return 1;
    case 'fabric':
      return 4;
    case 'quilt':
      return 5;
    case 'neoforge':
      return 6;
    default:
      return undefined;
  }
}

export function mapCurseForgeClassIdToType(classId?: number): ProjectType {
  switch (classId) {
    case 4471:
      return 'modpack';
    case 12:
      return 'resourcepack';
    case 6552:
      return 'shader';
    case 6945:
      return 'datapack';
    case 6:
    default:
      return 'mod';
  }
}

function mapReleaseType(val?: number): ReleaseType {
  if (val === 2) return 'beta';
  if (val === 3) return 'alpha';
  return 'release';
}

function normalizeUrlOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export interface CurseForgeRawAuthor {
  id?: number;
  name?: string;
  url?: string;
}

export interface CurseForgeRawAsset {
  id?: number;
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  url?: string;
}

export interface CurseForgeRawFileIndex {
  gameVersion?: string;
  fileId?: number;
  filename?: string;
  releaseType?: number;
  modLoader?: number;
}

export interface CurseForgeRawMod {
  id: number;
  name: string;
  slug: string;
  summary?: string;
  classId?: number;
  downloadCount?: number;
  thumbsUpCount?: number;
  dateCreated?: string;
  dateModified?: string;
  dateReleased?: string;
  allowModDistribution?: boolean | null;
  logo?: { thumbnailUrl?: string; url?: string } | null;
  authors?: CurseForgeRawAuthor[];
  categories?: Array<{ id?: number; name?: string; slug?: string }>;
  screenshots?: CurseForgeRawAsset[];
  links?: {
    websiteUrl?: string;
    wikiUrl?: string;
    issuesUrl?: string;
    sourceUrl?: string;
  };
  latestFilesIndexes?: CurseForgeRawFileIndex[];
}

export interface CurseForgeRawFile {
  id: number;
  modId: number;
  displayName?: string;
  fileName?: string;
  releaseType?: number;
  fileDate?: string;
  fileLength?: number;
  downloadCount?: number;
  downloadUrl?: string | null;
  hashes?: Array<{ value: string; algo: number }>; // algo 1 = sha1, 2 = md5
  gameVersions?: string[];
  dependencies?: Array<{ modId: number; relationType: number }>;
  isAvailable?: boolean;
  isServerPack?: boolean;
}

export function normalizeCurseForgeMod(raw: CurseForgeRawMod): ModProjectSummary {
  const author = raw.authors?.[0]?.name?.trim() || 'Unknown creator';
  const categories = (raw.categories ?? [])
    .map((c) => (c.slug || c.name || '').toLowerCase().trim())
    .filter(Boolean);
  const loaderSet = new Set<string>();
  const versionSet = new Set<string>();

  for (const idx of raw.latestFilesIndexes ?? []) {
    const loader = mapCurseForgeLoader(idx.modLoader);
    if (loader) loaderSet.add(loader);
    if (idx.gameVersion) versionSet.add(idx.gameVersion);
  }

  return {
    id: `cf:${raw.id}`,
    slug: raw.slug || `cf-${raw.id}`,
    title: raw.name || raw.slug || `CurseForge ${raw.id}`,
    description: raw.summary || '',
    author,
    project_type: mapCurseForgeClassIdToType(raw.classId),
    categories,
    display_categories: categories.slice(0, 5),
    client_side: 'unknown' as EnvSupport,
    server_side: 'unknown' as EnvSupport,
    downloads: Number(raw.downloadCount ?? 0),
    follows: Number(raw.thumbsUpCount ?? 0),
    icon_url: normalizeUrlOrNull(raw.logo?.thumbnailUrl ?? raw.logo?.url),
    featured_gallery: normalizeUrlOrNull(raw.screenshots?.[0]?.url ?? raw.screenshots?.[0]?.thumbnailUrl),
    date_created: raw.dateCreated,
    date_modified: raw.dateModified ?? raw.dateReleased,
    loaders: Array.from(loaderSet),
    versions: Array.from(versionSet),
    provider: 'curseforge',
    externalUrl: normalizeUrlOrNull(raw.links?.websiteUrl) ?? undefined,
    distributionRestricted: raw.allowModDistribution === false,
  };
}

export function normalizeCurseForgeDetail(
  raw: CurseForgeRawMod,
  bodyMarkdownOrText?: string
): ModProjectDetail {
  const base = normalizeCurseForgeMod(raw);
  return {
    ...base,
    body: bodyMarkdownOrText || raw.summary || 'No extended description returned by CurseForge.',
    issues_url: normalizeUrlOrNull(raw.links?.issuesUrl),
    source_url: normalizeUrlOrNull(raw.links?.sourceUrl),
    wiki_url: normalizeUrlOrNull(raw.links?.wikiUrl),
    discord_url: null,
    donation_urls: [],
    gallery: (raw.screenshots ?? [])
      .filter((s) => normalizeUrlOrNull(s.url ?? s.thumbnailUrl))
      .map((s, idx) => ({
        url: normalizeUrlOrNull(s.url ?? s.thumbnailUrl)!,
        featured: idx === 0,
        title: s.title ?? null,
        description: s.description ?? null,
      })),
    published: raw.dateCreated ?? '',
    updated: raw.dateModified ?? raw.dateReleased ?? '',
  };
}

function mapCurseForgeRelation(relationType: number): ModDependency['dependency_type'] {
  // CurseForge FileRelationType: 1=EmbeddedLibrary, 2=OptionalDependency, 3=RequiredDependency, 4=Tool, 5=Incompatible, 6=Include
  switch (relationType) {
    case 3:
      return 'required';
    case 5:
      return 'incompatible';
    case 1:
    case 6:
      return 'embedded';
    case 2:
    case 4:
    default:
      return 'optional';
  }
}

export function normalizeCurseForgeFile(raw: CurseForgeRawFile): ModVersion {
  const loaderSet = new Set<string>();
  const mcVersions: string[] = [];

  for (const tag of raw.gameVersions ?? []) {
    const lower = tag.toLowerCase();
    if (lower === 'fabric' || lower === 'forge' || lower === 'neoforge' || lower === 'quilt') {
      loaderSet.add(lower);
    } else if (/^\d+\.\d+/.test(tag)) {
      mcVersions.push(tag);
    }
  }

  const sha1 = raw.hashes?.find((h) => h.algo === 1)?.value;
  const restricted = !raw.downloadUrl;
  const safeUrl = normalizeUrlOrNull(raw.downloadUrl) ?? '';

  return {
    id: `cf-file:${raw.id}`,
    project_id: `cf:${raw.modId}`,
    name: raw.displayName || raw.fileName || `File ${raw.id}`,
    version_number: raw.displayName || raw.fileName || String(raw.id),
    changelog: null,
    date_published: raw.fileDate ?? '',
    downloads: Number(raw.downloadCount ?? 0),
    version_type: mapReleaseType(raw.releaseType),
    files: [
      {
        hashes: sha1 ? { sha1 } : {},
        url: safeUrl,
        filename: raw.fileName || `curseforge-${raw.modId}-${raw.id}.jar`,
        primary: true,
        size: Number(raw.fileLength ?? 0),
      },
    ],
    dependencies: (raw.dependencies ?? []).map((d) => ({
      project_id: `cf:${d.modId}`,
      version_id: null,
      file_name: null,
      dependency_type: mapCurseForgeRelation(d.relationType),
    })),
    game_versions: mcVersions,
    loaders: Array.from(loaderSet),
    provider: 'curseforge',
    distributionRestricted: restricted,
  };
}

export interface UnifiedProjectGroup {
  primary: ModProjectSummary;
  alternates: ModProjectSummary[];
  matchReason?: string;
}

function normalizeAuthor(author: string): string {
  return author.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeSlug(slug: string): string {
  return slug.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeRepoUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('github.com') || parsed.hostname.includes('gitlab.com')) {
      return `${parsed.hostname}${parsed.pathname.replace(/\.git$/i, '').replace(/\/+$/, '')}`.toLowerCase();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifies cross-provider duplicates strictly:
 * requires matching repository URL, OR exact normalized slug + matching author + same project_type.
 * Never merges unrelated mods solely because their display titles match.
 */
export function areVerifiedCrossProviderDuplicates(
  a: ModProjectSummary,
  b: ModProjectSummary
): { matched: boolean; reason?: string } {
  if (a.provider === b.provider) return { matched: false };
  if (a.project_type !== b.project_type) return { matched: false };

  const repoA = normalizeRepoUrl(a.sourceUrl);
  const repoB = normalizeRepoUrl(b.sourceUrl);
  if (repoA && repoB && repoA === repoB) {
    return { matched: true, reason: 'Matching source repository' };
  }

  const slugA = normalizeSlug(a.slug);
  const slugB = normalizeSlug(b.slug);
  const authorA = normalizeAuthor(a.author);
  const authorB = normalizeAuthor(b.author);

  if (
    slugA.length >= 3 &&
    slugA === slugB &&
    authorA.length >= 2 &&
    authorB.length >= 2 &&
    authorA === authorB
  ) {
    return { matched: true, reason: 'Matching slug, creator, and project type' };
  }

  return { matched: false };
}

export function groupUnifiedResults(items: ModProjectSummary[]): UnifiedProjectGroup[] {
  const groups: UnifiedProjectGroup[] = [];
  for (const item of items) {
    let matchedGroup: UnifiedProjectGroup | null = null;
    let matchedReason: string | undefined;

    for (const g of groups) {
      const check = areVerifiedCrossProviderDuplicates(g.primary, item);
      if (check.matched) {
        matchedGroup = g;
        matchedReason = check.reason;
        break;
      }
    }

    if (matchedGroup) {
      // Prefer Modrinth as primary when unrestricted download metadata is richer
      if (matchedGroup.primary.provider !== 'modrinth' && item.provider === 'modrinth') {
        matchedGroup.alternates.push(matchedGroup.primary);
        matchedGroup.primary = item;
      } else {
        matchedGroup.alternates.push(item);
      }
      matchedGroup.matchReason = matchedReason;
    } else {
      groups.push({ primary: item, alternates: [] });
    }
  }
  return groups;
}
