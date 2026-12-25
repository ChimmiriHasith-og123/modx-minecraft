import { z } from 'zod';

export const LoaderSchema = z.enum(['fabric', 'forge', 'neoforge', 'quilt']);
export type ModLoader = z.infer<typeof LoaderSchema>;

export const ProjectTypeSchema = z.enum([
  'mod',
  'modpack',
  'resourcepack',
  'shader',
  'datapack',
  'plugin',
]);
export type ProjectType = z.infer<typeof ProjectTypeSchema>;

export const EnvSupportSchema = z.enum(['required', 'optional', 'unsupported', 'unknown']);
export type EnvSupport = z.infer<typeof EnvSupportSchema>;

export const ReleaseTypeSchema = z.enum(['release', 'beta', 'alpha']);
export type ReleaseType = z.infer<typeof ReleaseTypeSchema>;

export const DependencyTypeSchema = z.enum([
  'required',
  'optional',
  'incompatible',
  'embedded',
]);
export type DependencyType = z.infer<typeof DependencyTypeSchema>;

export const CompatibilityStatusSchema = z.enum([
  'metadata-compatible',
  'known-conflict',
  'unresolved',
  'runtime-tested',
]);
export type CompatibilityStatus = z.infer<typeof CompatibilityStatusSchema>;

export const RuleVerificationSchema = z.enum([
  'provider-declared',
  'runtime-confirmed',
  'community-reported',
  'unverified',
]);
export type RuleVerification = z.infer<typeof RuleVerificationSchema>;

export const ProviderIdSchema = z.enum(['modrinth', 'curseforge', 'github', 'local']);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export interface ModDependency {
  version_id: string | null;
  project_id: string | null;
  file_name: string | null;
  dependency_type: DependencyType;
}

export interface ModVersionFile {
  hashes: {
    sha1?: string;
    sha512?: string;
  };
  url: string;
  filename: string;
  primary: boolean;
  size: number;
}

export interface ModVersion {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  changelog?: string | null;
  date_published: string;
  downloads: number;
  version_type: ReleaseType;
  files: ModVersionFile[];
  dependencies: ModDependency[];
  game_versions: string[];
  loaders: string[];
  provider: ProviderId;
  distributionRestricted?: boolean;
}

export interface ModGalleryItem {
  url: string;
  featured: boolean;
  title?: string | null;
  description?: string | null;
  created?: string;
  ordering?: number;
}

export interface ModProjectSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  project_type: ProjectType;
  categories: string[];
  display_categories?: string[];
  client_side: EnvSupport;
  server_side: EnvSupport;
  downloads: number;
  follows: number;
  icon_url: string | null;
  featured_gallery?: string | null;
  date_created?: string;
  date_modified?: string;
  latest_version?: string;
  license?: string;
  loaders?: string[];
  versions?: string[];
  provider: ProviderId;
  color?: number | null;
  externalUrl?: string;
  sourceUrl?: string;
  distributionRestricted?: boolean;
  alternateProviders?: Array<{ provider: ProviderId; id: string; slug: string; reason?: string }>;
}

export interface ModProjectDetail extends ModProjectSummary {
  body: string;
  issues_url?: string | null;
  source_url?: string | null;
  wiki_url?: string | null;
  discord_url?: string | null;
  donation_urls?: Array<{ id: string; platform: string; url: string }>;
  team_id?: string | null;
  license_id?: string;
  license_name?: string;
  license_url?: string | null;
  gallery: ModGalleryItem[];
  published: string;
  updated: string;
  status?: string;
}

export interface TeamMember {
  user: {
    id: string;
    username: string;
    name?: string | null;
    avatar_url?: string | null;
    bio?: string | null;
    role?: string;
    badges?: number;
  };
  role: string;
  is_owner?: boolean;
}

export interface HardwareProfile {
  id: string;
  name: string;
  deviceType:
    | 'low-end-pc'
    | 'mid-range-pc'
    | 'high-end-pc'
    | 'gaming-laptop'
    | 'android-launcher'
    | 'dedicated-server'
    | 'custom';
  systemRamMB: number;
  allocatedRamMB: number;
  cpuDescription?: string;
  gpuDescription?: string;
  priority:
    | 'max-performance'
    | 'balanced'
    | 'max-visuals'
    | 'low-memory'
    | 'mobile-friendly'
    | 'server-focused';
}

export interface PackModEntry {
  projectId: string;
  slug: string;
  title: string;
  author: string;
  iconUrl: string | null;
  projectType: ProjectType;
  categories: string[];
  provider: ProviderId;
  versionId: string;
  versionNumber: string;
  versionType: ReleaseType;
  fileName: string;
  fileSize: number;
  downloadUrl: string;
  hashes: { sha1?: string; sha512?: string };
  clientSide: EnvSupport;
  serverSide: EnvSupport;
  enabled: boolean;
  pinned: boolean;
  installedAs: 'user' | 'dependency' | 'optimization' | 'local';
  requiredBy: string[];
  dependencies: ModDependency[];
  compatibilityStatus: CompatibilityStatus;
  gameVersions: string[];
  loaders: string[];
  datePublished?: string;
  license?: string;
  distributionRestricted?: boolean;
  externalUrl?: string;
}

export interface PackSnapshot {
  id: string;
  createdAt: string;
  description: string;
  minecraftVersion: string;
  loader: ModLoader;
  mods: PackModEntry[];
}

export interface ProgressionStage {
  stage: string;
  title: string;
  summary: string;
  objectives: string[];
  relatedMods: string[];
}

export interface WorldEntry {
  id: string;
  name: string;
  seed?: string;
  generator?: string;
  minecraftVersion: string;
  fileName?: string;
  fileSize?: number;
  attachedDatapackIds: string[];
  backupNote?: string;
  source: 'local' | 'created' | 'catalog';
  addedAt: string;
  warning?: string;
}

export interface ProjectAssetEntry {
  id: string;
  kind: 'datapack' | 'resourcepack' | 'shader';
  name: string;
  fileName: string;
  fileSize: number;
  minecraftVersion?: string;
  packFormat?: number;
  enabled: boolean;
  priority: number;
  attachedWorldId?: string;
  provider: ProviderId;
  projectId?: string;
  slug?: string;
  downloadUrl?: string;
  hashes?: { sha1?: string; sha512?: string };
  requiredRenderingDep?: string;
  addedAt: string;
}

export type HostingProviderId =
  | 'falix'
  | 'aternos'
  | 'exaroton'
  | 'minehut'
  | 'pterodactyl'
  | 'mcserverhosting'
  | 'self-hosted';

export interface ManualServerProfile {
  providerId: HostingProviderId;
  serverName: string;
  serverAddress?: string;
  allocatedRamMB: number;
  cpuDescription?: string;
  storageLimitGB: number;
  expectedPlayers: number;
  minecraftVersion: string;
  loader: ModLoader;
  existingMods?: string[];
  isPublishedDefault: boolean;
  notes?: string;
}

export interface Modpack {
  id: string;
  name: string;
  description: string;
  iconUrl?: string | null;
  minecraftVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  tags: string[];
  archived: boolean;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  hardwareProfile: HardwareProfile;
  mods: PackModEntry[];
  snapshots: PackSnapshot[];
  progression?: ProgressionStage[];
  lastValidatedAt?: string | null;
  validationStatus?: CompatibilityStatus;
  notes?: string;
  // Universal Project Workspace extensions (all optional for full backward compatibility)
  projectKind?: 'singleplayer' | 'multiplayer';
  worlds?: WorldEntry[];
  datapacks?: ProjectAssetEntry[];
  resourcePacks?: ProjectAssetEntry[];
  shaders?: ProjectAssetEntry[];
  serverProfile?: ManualServerProfile;
}

export const CompatibilityRuleSchema = z.object({
  id: z.string().min(1),
  projects: z.array(z.string()).min(1),
  affectedVersions: z.array(z.string()).default(['*']),
  minecraftVersions: z.array(z.string()).default(['*']),
  loaders: z.array(LoaderSchema).default(['fabric', 'forge', 'neoforge', 'quilt']),
  conflictType: z.enum([
    'incompatible',
    'redundant',
    'crash-risk',
    'loader-mismatch',
    'memory-warning',
    'client-only-on-server',
  ]),
  title: z.string(),
  description: z.string(),
  evidenceSource: z.string(),
  suggestedResolution: z.string(),
  verificationStatus: RuleVerificationSchema,
  lastVerified: z.string(),
});
export type CompatibilityRule = z.infer<typeof CompatibilityRuleSchema>;

export interface ConflictDetail {
  id: string;
  severity: 'error' | 'warning' | 'info';
  type:
    | 'missing-dependency'
    | 'version-conflict'
    | 'declared-incompatibility'
    | 'community-rule'
    | 'duplicate-project'
    | 'loader-mismatch'
    | 'mc-version-mismatch'
    | 'environment-mismatch'
    | 'circular-dependency';
  title: string;
  message: string;
  affectedProjectIds: string[];
  suggestions: string[];
  verificationStatus: RuleVerification;
}

export interface DependencyGraphNode {
  id: string;
  title: string;
  slug: string;
  versionNumber: string;
  role: 'user' | 'dependency' | 'optimization' | 'unresolved' | 'conflict';
  requiredByCount: number;
  dependsOnCount: number;
  orphaned: boolean;
}

export interface DependencyGraphEdge {
  from: string;
  to: string;
  type: DependencyType;
  resolved: boolean;
  constraintVersionId?: string | null;
}

export interface ResolutionResult {
  status: CompatibilityStatus;
  resolvedMods: PackModEntry[];
  addedDependencies: PackModEntry[];
  optionalSuggestions: Array<{
    projectId: string;
    requiredByTitle: string;
  }>;
  conflicts: ConflictDetail[];
  unresolvedDependencies: Array<{
    projectId: string | null;
    versionId: string | null;
    fileName: string | null;
    requiredByProjectId: string;
    requiredByTitle: string;
    reason: string;
  }>;
  graph: {
    nodes: DependencyGraphNode[];
    edges: DependencyGraphEdge[];
  };
  explanations: string[];
  backtracksUsed: number;
  resolvedAt: string;
}

export interface DiagnosticIssue {
  id: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  confidence: 'confirmed' | 'suspected';
  category: string;
  evidence: string;
  affectedProjects: string[];
  explanation: string;
  recommendedRepair: string;
  alternativeRepair?: string;
  source?: string;
}

export interface SyncPlayerProfile {
  id: string;
  nickname: string;
  platform: 'windows' | 'macos' | 'linux' | 'android-launcher';
  systemRamMB: number;
  allocatedRamMB: number;
  hardwareTier: 'low-end-pc' | 'mid-range-pc' | 'high-end-pc' | 'gaming-laptop' | 'android-launcher';
  preferVisuals: boolean;
}

export interface ModxLockfile {
  schemaVersion: '1.0.0';
  packId: string;
  packName: string;
  minecraftVersion: string;
  loader: ModLoader;
  loaderVersion?: string;
  generatedAt: string;
  generator: string;
  resolutionStatus: CompatibilityStatus;
  entries: Array<{
    provider: ProviderId;
    projectId: string;
    slug: string;
    title: string;
    versionId: string;
    versionNumber: string;
    fileName: string;
    fileSize: number;
    downloadUrl: string;
    hashes: { sha1?: string; sha512?: string };
    clientSide: EnvSupport;
    serverSide: EnvSupport;
    installedAs: 'user' | 'dependency' | 'optimization' | 'local';
    pinned: boolean;
    enabled: boolean;
    dependencies: ModDependency[];
  }>;
}

export const CreatePackSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).default(''),
  minecraftVersion: z.string().trim().min(3).max(20),
  loader: LoaderSchema,
  tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
});

export interface DownloadHistoryItem {
  id: string;
  packId?: string;
  packName?: string;
  fileName: string;
  format: string;
  sizeBytes: number;
  status: 'completed' | 'failed' | 'cancelled';
  createdAt: string;
  error?: string;
}

export interface ModCollection {
  id: string;
  name: string;
  description: string;
  projectIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedSearch {
  id: string;
  label: string;
  query: string;
  loader?: string;
  mcVersion?: string;
  projectType?: string;
  category?: string;
  createdAt: string;
}
