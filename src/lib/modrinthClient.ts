import type {
  EnvSupport,
  ModProjectDetail,
  ModProjectSummary,
  ModVersion,
  ProjectType,
  TeamMember,
} from '../../packages/core/schemas.ts';
import type { ResolverProvider } from '../../packages/core/resolver.ts';

export interface SearchOptions {
  query?: string;
  limit?: number;
  offset?: number;
  index?: 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated';
  projectType?: ProjectType | 'all';
  loader?: string;
  mcVersion?: string;
  category?: string;
  clientSide?: string;
  serverSide?: string;
  signal?: AbortSignal;
}

export interface SearchResponse {
  hits: ModProjectSummary[];
  offset: number;
  limit: number;
  total_hits: number;
}

function normalizeEnv(val?: string): EnvSupport {
  if (val === 'required' || val === 'optional' || val === 'unsupported') return val;
  return 'unknown';
}

function normalizeProjectType(val?: string): ProjectType {
  if (
    val === 'mod' ||
    val === 'modpack' ||
    val === 'resourcepack' ||
    val === 'shader' ||
    val === 'datapack' ||
    val === 'plugin'
  ) {
    return val;
  }
  return 'mod';
}

function normalizeSummary(raw: Record<string, unknown>): ModProjectSummary {
  const id = String(raw.project_id ?? raw.id ?? '');
  return {
    id,
    slug: String(raw.slug ?? id),
    title: String(raw.title ?? raw.slug ?? 'Untitled'),
    description: String(raw.description ?? ''),
    author: String(raw.author ?? 'Unknown creator'),
    project_type: normalizeProjectType(typeof raw.project_type === 'string' ? raw.project_type : undefined),
    categories: Array.isArray(raw.categories) ? (raw.categories as string[]) : [],
    display_categories: Array.isArray(raw.display_categories)
      ? (raw.display_categories as string[])
      : undefined,
    client_side: normalizeEnv(typeof raw.client_side === 'string' ? raw.client_side : undefined),
    server_side: normalizeEnv(typeof raw.server_side === 'string' ? raw.server_side : undefined),
    downloads: Number(raw.downloads ?? 0),
    follows: Number(raw.followers ?? raw.follows ?? 0),
    icon_url: typeof raw.icon_url === 'string' ? raw.icon_url : null,
    featured_gallery: typeof raw.featured_gallery === 'string' ? raw.featured_gallery : null,
    date_created: typeof raw.date_created === 'string' ? raw.date_created : typeof raw.published === 'string' ? raw.published : undefined,
    date_modified: typeof raw.date_modified === 'string' ? raw.date_modified : typeof raw.updated === 'string' ? raw.updated : undefined,
    latest_version: typeof raw.latest_version === 'string' ? raw.latest_version : undefined,
    license:
      typeof raw.license === 'string'
        ? raw.license
        : raw.license && typeof raw.license === 'object' && 'id' in raw.license
        ? String((raw.license as { id?: string }).id ?? '')
        : undefined,
    loaders: Array.isArray(raw.loaders)
      ? (raw.loaders as string[])
      : Array.isArray(raw.categories)
      ? (raw.categories as string[]).filter((c) => ['fabric', 'forge', 'neoforge', 'quilt'].includes(c))
      : [],
    versions: Array.isArray(raw.versions)
      ? (raw.versions as string[])
      : Array.isArray(raw.game_versions)
      ? (raw.game_versions as string[])
      : [],
    provider: 'modrinth',
    color: typeof raw.color === 'number' ? raw.color : null,
  };
}

function normalizeDetail(raw: Record<string, unknown>, authorFallback?: string): ModProjectDetail {
  const base = normalizeSummary(raw);
  const licenseObj = raw.license && typeof raw.license === 'object' ? (raw.license as { id?: string; name?: string; url?: string }) : undefined;
  return {
    ...base,
    author: authorFallback || base.author,
    body: String(raw.body ?? ''),
    issues_url: typeof raw.issues_url === 'string' ? raw.issues_url : null,
    source_url: typeof raw.source_url === 'string' ? raw.source_url : null,
    wiki_url: typeof raw.wiki_url === 'string' ? raw.wiki_url : null,
    discord_url: typeof raw.discord_url === 'string' ? raw.discord_url : null,
    donation_urls: Array.isArray(raw.donation_urls)
      ? (raw.donation_urls as Array<{ id: string; platform: string; url: string }>)
      : [],
    team_id: typeof raw.team === 'string' ? raw.team : null,
    license_id: licenseObj?.id ?? base.license,
    license_name: licenseObj?.name ?? base.license,
    license_url: licenseObj?.url ?? null,
    gallery: Array.isArray(raw.gallery) ? (raw.gallery as ModProjectDetail['gallery']) : [],
    published: String(raw.published ?? base.date_created ?? ''),
    updated: String(raw.updated ?? base.date_modified ?? ''),
    status: typeof raw.status === 'string' ? raw.status : undefined,
  };
}

function normalizeVersion(raw: Record<string, unknown>): ModVersion {
  return {
    id: String(raw.id ?? ''),
    project_id: String(raw.project_id ?? ''),
    name: String(raw.name ?? raw.version_number ?? ''),
    version_number: String(raw.version_number ?? ''),
    changelog: typeof raw.changelog === 'string' ? raw.changelog : null,
    date_published: String(raw.date_published ?? ''),
    downloads: Number(raw.downloads ?? 0),
    version_type:
      raw.version_type === 'alpha' || raw.version_type === 'beta' ? raw.version_type : 'release',
    files: Array.isArray(raw.files) ? (raw.files as ModVersion['files']) : [],
    dependencies: Array.isArray(raw.dependencies) ? (raw.dependencies as ModVersion['dependencies']) : [],
    game_versions: Array.isArray(raw.game_versions) ? (raw.game_versions as string[]) : [],
    loaders: Array.isArray(raw.loaders) ? (raw.loaders as string[]) : [],
    provider: 'modrinth',
  };
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && 'error' in data && String((data as { error: unknown }).error)) ||
      `Request failed with HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export async function searchModrinth(opts: SearchOptions): Promise<SearchResponse> {
  const facets: string[][] = [];
  if (opts.projectType && opts.projectType !== 'all') {
    facets.push([`project_type:${opts.projectType}`]);
  }
  if (opts.loader && opts.loader !== 'all') {
    facets.push([`categories:${opts.loader}`]);
  }
  if (opts.mcVersion && opts.mcVersion !== 'all') {
    facets.push([`versions:${opts.mcVersion}`]);
  }
  if (opts.category && opts.category !== 'all') {
    facets.push([`categories:${opts.category}`]);
  }
  if (opts.clientSide && opts.clientSide !== 'all') {
    facets.push([`client_side:${opts.clientSide}`]);
  }
  if (opts.serverSide && opts.serverSide !== 'all') {
    facets.push([`server_side:${opts.serverSide}`]);
  }

  const params = new URLSearchParams();
  if (opts.query?.trim()) params.set('query', opts.query.trim());
  params.set('limit', String(opts.limit ?? 20));
  params.set('offset', String(opts.offset ?? 0));
  params.set('index', opts.index ?? 'relevance');
  if (facets.length > 0) params.set('facets', JSON.stringify(facets));

  const res = await fetch(`/api/modrinth/search?${params.toString()}`, { signal: opts.signal });
  const data = (await parseJsonOrThrow(res)) as {
    hits: Array<Record<string, unknown>>;
    offset: number;
    limit: number;
    total_hits: number;
  };
  return {
    hits: (data.hits ?? []).map(normalizeSummary),
    offset: data.offset ?? 0,
    limit: data.limit ?? 20,
    total_hits: data.total_hits ?? 0,
  };
}

export async function getProjectWithTeam(
  idOrSlug: string,
  signal?: AbortSignal
): Promise<{ project: ModProjectDetail; members: TeamMember[] }> {
  const res = await fetch(`/api/modrinth/project/${encodeURIComponent(idOrSlug)}`, { signal });
  const data = (await parseJsonOrThrow(res)) as {
    project: Record<string, unknown>;
    members: TeamMember[];
  };
  const owner =
    data.members?.find((m) => m.is_owner)?.user?.username ??
    data.members?.[0]?.user?.username ??
    '';
  return {
    project: normalizeDetail(data.project, owner),
    members: data.members ?? [],
  };
}

export async function getProjectVersions(
  idOrSlug: string,
  options?: { loaders?: string[]; gameVersions?: string[]; signal?: AbortSignal }
): Promise<ModVersion[]> {
  const params = new URLSearchParams();
  if (options?.loaders?.length) params.set('loaders', JSON.stringify(options.loaders));
  if (options?.gameVersions?.length) params.set('game_versions', JSON.stringify(options.gameVersions));
  const qs = params.toString();
  const res = await fetch(
    `/api/modrinth/project/${encodeURIComponent(idOrSlug)}/versions${qs ? `?${qs}` : ''}`,
    { signal: options?.signal }
  );
  const data = (await parseJsonOrThrow(res)) as Array<Record<string, unknown>>;
  return (Array.isArray(data) ? data : []).map(normalizeVersion);
}

export async function getProjectsBatch(ids: string[]): Promise<ModProjectSummary[]> {
  if (ids.length === 0) return [];
  const res = await fetch(`/api/modrinth/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`);
  const data = (await parseJsonOrThrow(res)) as Array<Record<string, unknown>>;
  return (Array.isArray(data) ? data : []).map((raw) => normalizeSummary(raw));
}

export async function getVersionById(versionId: string): Promise<ModVersion | null> {
  const res = await fetch(`/api/modrinth/version/${encodeURIComponent(versionId)}`);
  if (res.status === 404) return null;
  const data = (await parseJsonOrThrow(res)) as Record<string, unknown>;
  return normalizeVersion(data);
}

export async function getCreatorProfile(idOrName: string): Promise<{
  user: TeamMember['user'];
  projects: ModProjectSummary[];
}> {
  const res = await fetch(`/api/modrinth/user/${encodeURIComponent(idOrName)}`);
  const data = (await parseJsonOrThrow(res)) as {
    user: TeamMember['user'];
    projects: Array<Record<string, unknown>>;
  };
  return {
    user: data.user,
    projects: (data.projects ?? []).map(normalizeSummary),
  };
}

export interface ModrinthStatus {
  reachable: boolean;
  latencyMs: number;
  rateLimitRemaining: number | null;
  rateLimitLimit: number | null;
  cacheEntries?: number;
  error?: string;
}

export async function getModrinthStatus(): Promise<ModrinthStatus> {
  const res = await fetch('/api/modrinth/status');
  return (await res.json()) as ModrinthStatus;
}

export interface UnifiedProviderStatus {
  modrinth: ModrinthStatus & { configured?: boolean };
  curseforge: {
    configured: boolean;
    reachable: boolean;
    latencyMs: number;
    authStatus?: string;
    note?: string;
    error?: string;
  };
  aiConfigured: boolean;
}

export async function getProvidersStatus(): Promise<UnifiedProviderStatus> {
  const res = await fetch('/api/providers/status');
  return (await res.json()) as UnifiedProviderStatus;
}

export interface UnifiedSearchResponse extends SearchResponse {
  providers?: {
    modrinth: { searched: boolean; count: number };
    curseforge: { searched: boolean; configured: boolean; count: number };
  };
  errors?: Record<string, string>;
}

export async function searchUnified(
  opts: SearchOptions & { provider?: 'all' | 'modrinth' | 'curseforge' }
): Promise<UnifiedSearchResponse> {
  const facets: string[][] = [];
  if (opts.projectType && opts.projectType !== 'all') facets.push([`project_type:${opts.projectType}`]);
  if (opts.loader && opts.loader !== 'all') facets.push([`categories:${opts.loader}`]);
  if (opts.mcVersion && opts.mcVersion !== 'all') facets.push([`versions:${opts.mcVersion}`]);
  if (opts.category && opts.category !== 'all') facets.push([`categories:${opts.category}`]);
  if (opts.clientSide && opts.clientSide !== 'all') facets.push([`client_side:${opts.clientSide}`]);
  if (opts.serverSide && opts.serverSide !== 'all') facets.push([`server_side:${opts.serverSide}`]);

  const params = new URLSearchParams();
  if (opts.query?.trim()) params.set('query', opts.query.trim());
  params.set('limit', String(opts.limit ?? 24));
  params.set('offset', String(opts.offset ?? 0));
  params.set('index', opts.index ?? 'downloads');
  params.set('provider', opts.provider ?? 'all');
  if (opts.projectType) params.set('projectType', opts.projectType);
  if (opts.loader) params.set('loader', opts.loader);
  if (opts.mcVersion) params.set('mcVersion', opts.mcVersion);
  if (facets.length > 0) params.set('facets', JSON.stringify(facets));

  const res = await fetch(`/api/unified/search?${params.toString()}`, { signal: opts.signal });
  const data = (await parseJsonOrThrow(res)) as UnifiedSearchResponse;
  return data;
}

export async function getUnifiedProjectWithTeam(
  idOrSlug: string,
  signal?: AbortSignal
): Promise<{ project: ModProjectDetail; members: TeamMember[] }> {
  if (idOrSlug.startsWith('cf:')) {
    const numericId = idOrSlug.slice(3);
    const res = await fetch(`/api/curseforge/mod/${encodeURIComponent(numericId)}`, { signal });
    return (await parseJsonOrThrow(res)) as { project: ModProjectDetail; members: TeamMember[] };
  }
  return getProjectWithTeam(idOrSlug, signal);
}

export async function getUnifiedProjectVersions(
  idOrSlug: string,
  options?: { loaders?: string[]; gameVersions?: string[]; signal?: AbortSignal }
): Promise<ModVersion[]> {
  if (idOrSlug.startsWith('cf:')) {
    const numericId = idOrSlug.slice(3);
    const params = new URLSearchParams();
    if (options?.loaders?.[0]) params.set('loader', options.loaders[0]);
    if (options?.gameVersions?.[0]) params.set('gameVersion', options.gameVersions[0]);
    const res = await fetch(
      `/api/curseforge/mod/${encodeURIComponent(numericId)}/files${params.toString() ? `?${params.toString()}` : ''}`,
      { signal: options?.signal }
    );
    return (await parseJsonOrThrow(res)) as ModVersion[];
  }
  return getProjectVersions(idOrSlug, options);
}

export async function clearModrinthCache(): Promise<void> {
  await fetch('/api/modrinth/cache/clear', { method: 'POST' });
}

export const modrinthResolverProvider: ResolverProvider = {
  getProject: async (idOrSlug: string) => {
    try {
      const { project } = await getUnifiedProjectWithTeam(idOrSlug);
      return project;
    } catch {
      return null;
    }
  },
  getVersions: async (idOrSlug: string, opts) => {
    return getUnifiedProjectVersions(idOrSlug, opts);
  },
  getVersionById: async (versionId: string) => {
    if (versionId.startsWith('cf-file:')) return null;
    return getVersionById(versionId);
  },
};
