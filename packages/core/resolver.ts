import { evaluateCompatibilityRules } from './compatibilityDb.ts';
import type {
  CompatibilityStatus,
  ConflictDetail,
  DependencyGraphEdge,
  DependencyGraphNode,
  ModLoader,
  ModProjectSummary,
  ModVersion,
  PackModEntry,
  ResolutionResult,
} from './schemas.ts';

export interface ResolverProvider {
  getProject: (idOrSlug: string) => Promise<ModProjectSummary | null>;
  getVersions: (
    idOrSlug: string,
    options?: { loaders?: string[]; gameVersions?: string[] }
  ) => Promise<ModVersion[]>;
  getVersionById?: (versionId: string) => Promise<ModVersion | null>;
}

export interface ResolvePackInput {
  minecraftVersion: string;
  loader: ModLoader;
  mods: PackModEntry[];
  environment?: 'client' | 'server' | 'both';
  maxBacktracks?: number;
  maxDepth?: number;
  maxNodes?: number;
}

const RELEASE_RANK: Record<string, number> = {
  release: 3,
  beta: 2,
  alpha: 1,
};

function compareVersionsDeterministic(a: ModVersion, b: ModVersion): number {
  const rankDiff = (RELEASE_RANK[b.version_type] ?? 0) - (RELEASE_RANK[a.version_type] ?? 0);
  if (rankDiff !== 0) return rankDiff;
  const dateDiff = new Date(b.date_published).getTime() - new Date(a.date_published).getTime();
  if (dateDiff !== 0) return dateDiff;
  return b.downloads - a.downloads;
}

function isVersionCompatibleWithPack(
  version: ModVersion,
  minecraftVersion: string,
  loader: ModLoader
): boolean {
  const mcOk = version.game_versions.includes(minecraftVersion);
  const loaderOk = version.loaders.map((l) => l.toLowerCase()).includes(loader.toLowerCase());
  return mcOk && loaderOk;
}

function buildEntryFromVersion(
  project: ModProjectSummary,
  version: ModVersion,
  installedAs: 'user' | 'dependency' | 'optimization' | 'local',
  requiredBy: string[],
  pinned: boolean
): PackModEntry {
  const primaryFile = version.files.find((f) => f.primary) ?? version.files[0];
  return {
    projectId: project.id,
    slug: project.slug,
    title: project.title,
    author: project.author,
    iconUrl: project.icon_url,
    projectType: project.project_type,
    categories: project.categories ?? [],
    provider: project.provider ?? 'modrinth',
    versionId: version.id,
    versionNumber: version.version_number,
    versionType: version.version_type,
    fileName: primaryFile?.filename ?? `${project.slug}-${version.version_number}.jar`,
    fileSize: primaryFile?.size ?? 0,
    downloadUrl: primaryFile?.url ?? '',
    hashes: primaryFile?.hashes ?? {},
    clientSide: project.client_side ?? 'unknown',
    serverSide: project.server_side ?? 'unknown',
    enabled: true,
    pinned,
    installedAs,
    requiredBy,
    dependencies: version.dependencies ?? [],
    compatibilityStatus: 'metadata-compatible',
    gameVersions: version.game_versions,
    loaders: version.loaders,
    datePublished: version.date_published,
    license: project.license,
  };
}

/**
 * Deterministic constraint-based backtracking dependency resolver.
 * Memoizes provider lookups, detects circular dependencies, flags
 * version conflicts & declared incompatibilities, and enforces search bounds.
 */
export async function resolveModpack(
  input: ResolvePackInput,
  provider: ResolverProvider
): Promise<ResolutionResult> {
  const {
    minecraftVersion,
    loader,
    mods,
    maxBacktracks = 120,
    maxDepth = 8,
    maxNodes = 240,
  } = input;

  const projectCache = new Map<string, ModProjectSummary | null>();
  const versionsCache = new Map<string, ModVersion[]>();
  const versionByIdCache = new Map<string, ModVersion | null>();

  async function fetchProject(idOrSlug: string): Promise<ModProjectSummary | null> {
    if (projectCache.has(idOrSlug)) return projectCache.get(idOrSlug) ?? null;
    try {
      const p = await provider.getProject(idOrSlug);
      projectCache.set(idOrSlug, p);
      if (p) {
        projectCache.set(p.id, p);
        projectCache.set(p.slug, p);
      }
      return p;
    } catch {
      projectCache.set(idOrSlug, null);
      return null;
    }
  }

  async function fetchCompatibleVersions(idOrSlug: string): Promise<ModVersion[]> {
    const key = `${idOrSlug}::${loader}::${minecraftVersion}`;
    if (versionsCache.has(key)) return versionsCache.get(key) ?? [];
    try {
      const list = await provider.getVersions(idOrSlug, {
        loaders: [loader],
        gameVersions: [minecraftVersion],
      });
      const filtered = list
        .filter((v) => isVersionCompatibleWithPack(v, minecraftVersion, loader))
        .sort(compareVersionsDeterministic);
      versionsCache.set(key, filtered);
      for (const v of filtered) versionByIdCache.set(v.id, v);
      return filtered;
    } catch {
      versionsCache.set(key, []);
      return [];
    }
  }

  async function fetchVersionById(versionId: string): Promise<ModVersion | null> {
    if (versionByIdCache.has(versionId)) return versionByIdCache.get(versionId) ?? null;
    if (!provider.getVersionById) return null;
    try {
      const v = await provider.getVersionById(versionId);
      versionByIdCache.set(versionId, v);
      return v;
    } catch {
      versionByIdCache.set(versionId, null);
      return null;
    }
  }

  const activeMods = mods.filter((m) => m.enabled);
  const existingById = new Map<string, PackModEntry>();
  const existingBySlug = new Map<string, PackModEntry>();
  const conflicts: ConflictDetail[] = [];
  const unresolvedDependencies: ResolutionResult['unresolvedDependencies'] = [];
  const optionalSuggestions: ResolutionResult['optionalSuggestions'] = [];
  const explanations: string[] = [];

  // Duplicate check (by exact ID and verified cross-provider slug+author match)
  const seenProjects = new Set<string>();
  const seenCrossProvider = new Map<string, PackModEntry>();
  for (const mod of activeMods) {
    if (seenProjects.has(mod.projectId)) {
      conflicts.push({
        id: `dup-${mod.projectId}`,
        severity: 'error',
        type: 'duplicate-project',
        title: `Duplicate project: ${mod.title}`,
        message: `${mod.title} appears more than once in this modpack.`,
        affectedProjectIds: [mod.projectId],
        suggestions: ['Remove duplicate entries and keep a single version.'],
        verificationStatus: 'provider-declared',
      });
      continue;
    }
    const normSlug = mod.slug.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normAuthor = mod.author.toLowerCase().replace(/[^a-z0-9]/g, '');
    const crossKey = `${normSlug}::${normAuthor}`;
    const existingCross = normSlug.length >= 3 && normAuthor.length >= 2 ? seenCrossProvider.get(crossKey) : undefined;
    if (existingCross && existingCross.provider !== mod.provider) {
      conflicts.push({
        id: `cross-dup-${existingCross.projectId}-${mod.projectId}`,
        severity: 'error',
        type: 'duplicate-project',
        title: `Cross-provider duplicate: ${mod.title}`,
        message: `${mod.title} appears from both ${existingCross.provider} and ${mod.provider} (matching slug and creator).`,
        affectedProjectIds: [existingCross.projectId, mod.projectId],
        suggestions: ['Keep only one provider copy to prevent duplicate mod crashes.'],
        verificationStatus: 'provider-declared',
      });
      continue;
    }
    seenProjects.add(mod.projectId);
    if (normSlug.length >= 3 && normAuthor.length >= 2) {
      seenCrossProvider.set(crossKey, mod);
    }
    existingById.set(mod.projectId, { ...mod, requiredBy: [] });
    existingBySlug.set(mod.slug, existingById.get(mod.projectId)!);
  }

  // Flag restricted downloads honestly (e.g. CurseForge creators opting out of 3rd-party distribution)
  for (const mod of existingById.values()) {
    if (mod.distributionRestricted || (mod.provider === 'curseforge' && !mod.downloadUrl)) {
      explanations.push(
        `${mod.title} (${mod.provider}) restricts direct automated downloads per creator preference. Exported packs will list it honestly for manual download.`
      );
    }
  }

  // Validate existing mods against target Minecraft version & loader
  for (const mod of existingById.values()) {
    if (mod.provider === 'local') continue;
    if (mod.gameVersions.length > 0 && !mod.gameVersions.includes(minecraftVersion)) {
      conflicts.push({
        id: `mc-mismatch-${mod.projectId}`,
        severity: 'error',
        type: 'mc-version-mismatch',
        title: `${mod.title} does not target Minecraft ${minecraftVersion}`,
        message: `Selected version ${mod.versionNumber} targets: ${mod.gameVersions.slice(0, 6).join(', ')}.`,
        affectedProjectIds: [mod.projectId],
        suggestions: [
          `Select a version of ${mod.title} built for ${minecraftVersion}.`,
          'Change the modpack Minecraft version or replace the mod.',
        ],
        verificationStatus: 'provider-declared',
      });
    }
    const lowerLoaders = mod.loaders.map((l) => l.toLowerCase());
    if (lowerLoaders.length > 0 && !lowerLoaders.includes(loader.toLowerCase())) {
      conflicts.push({
        id: `loader-mismatch-${mod.projectId}`,
        severity: 'error',
        type: 'loader-mismatch',
        title: `${mod.title} does not support ${loader}`,
        message: `Selected version ${mod.versionNumber} supports: ${mod.loaders.join(', ')}.`,
        affectedProjectIds: [mod.projectId],
        suggestions: [
          `Switch to a ${loader}-compatible version of ${mod.title}.`,
          `Consider searching for a ${loader} alternative.`,
        ],
        verificationStatus: 'provider-declared',
      });
    }
  }

  // Recursive constraint solver with pinned preference & bounded backtracking
  const resolvedMap = new Map<string, PackModEntry>(existingById);
  const addedDependenciesMap = new Map<string, PackModEntry>();
  const requiredConstraints = new Map<
    string,
    Array<{ versionId: string; requiredById: string; requiredByTitle: string }>
  >();
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const circularReported = new Set<string>();
  let backtracksUsed = 0;

  async function processModDependencies(entry: PackModEntry, depth: number): Promise<void> {
    if (depth > maxDepth || resolvedMap.size >= maxNodes) return;
    if (visiting.has(entry.projectId)) {
      const cycleKey = entry.projectId;
      if (!circularReported.has(cycleKey)) {
        circularReported.add(cycleKey);
        conflicts.push({
          id: `cycle-${entry.projectId}`,
          severity: 'info',
          type: 'circular-dependency',
          title: `Circular dependency detected around ${entry.title}`,
          message: `${entry.title} participates in a circular dependency reference. Loaders typically handle mutual references if compatible versions are present.`,
          affectedProjectIds: [entry.projectId],
          suggestions: ['Verify both mods match the same Minecraft version and loader.'],
          verificationStatus: 'provider-declared',
        });
      }
      return;
    }
    if (visited.has(entry.projectId)) return;
    visiting.add(entry.projectId);

    for (const dep of entry.dependencies ?? []) {
      if (dep.dependency_type === 'embedded') continue;

      if (dep.dependency_type === 'optional' && dep.project_id) {
        if (!resolvedMap.has(dep.project_id)) {
          optionalSuggestions.push({
            projectId: dep.project_id,
            requiredByTitle: entry.title,
          });
        }
        continue;
      }

      if (dep.dependency_type === 'incompatible' && dep.project_id) {
        const target = resolvedMap.get(dep.project_id);
        if (target) {
          conflicts.push({
            id: `incompat-${[entry.projectId, target.projectId].sort().join('-')}`,
            severity: 'error',
            type: 'declared-incompatibility',
            title: `${entry.title} is incompatible with ${target.title}`,
            message: `${entry.title} (${entry.versionNumber}) declares ${target.title} as incompatible.`,
            affectedProjectIds: [entry.projectId, target.projectId],
            suggestions: [
              `Disable or remove either ${entry.title} or ${target.title}.`,
              'Check if a newer release removes the incompatibility.',
            ],
            verificationStatus: 'provider-declared',
          });
        }
        continue;
      }

      // Required dependency
      if (dep.dependency_type === 'required') {
        let depProjectId = dep.project_id;
        let exactVersion: ModVersion | null = null;

        if (dep.version_id) {
          exactVersion = await fetchVersionById(dep.version_id);
          if (exactVersion && !depProjectId) depProjectId = exactVersion.project_id;
        }

        if (!depProjectId) {
          unresolvedDependencies.push({
            projectId: null,
            versionId: dep.version_id,
            fileName: dep.file_name,
            requiredByProjectId: entry.projectId,
            requiredByTitle: entry.title,
            reason: 'Dependency metadata does not specify a resolvable project identifier.',
          });
          continue;
        }

        // Track version constraint
        if (dep.version_id) {
          const list = requiredConstraints.get(depProjectId) ?? [];
          list.push({
            versionId: dep.version_id,
            requiredById: entry.projectId,
            requiredByTitle: entry.title,
          });
          requiredConstraints.set(depProjectId, list);
        }

        const existing = resolvedMap.get(depProjectId);
        if (existing) {
          if (!existing.requiredBy.includes(entry.projectId)) {
            existing.requiredBy.push(entry.projectId);
          }
          // Check exact version conflict with backtracking attempt
          if (dep.version_id && existing.versionId !== dep.version_id) {
            if (existing.pinned || backtracksUsed >= maxBacktracks) {
              conflicts.push({
                id: `vconflict-${depProjectId}-${entry.projectId}`,
                severity: 'error',
                type: 'version-conflict',
                title: `Version conflict for ${existing.title}`,
                message: `${entry.title} requires ${existing.title} version ID ${dep.version_id}, while the pack has ${existing.versionNumber} (${existing.versionId}) ${existing.pinned ? 'pinned' : 'selected'}.`,
                affectedProjectIds: [depProjectId, entry.projectId],
                suggestions: [
                  existing.pinned
                    ? `Unpin ${existing.title} to allow automatic version alignment.`
                    : `Select an alternate version of ${entry.title} compatible with ${existing.versionNumber}.`,
                ],
                verificationStatus: 'provider-declared',
              });
            } else {
              // Attempt bounded backtrack to required exact version if compatible with MC/loader
              backtracksUsed += 1;
              if (
                exactVersion &&
                isVersionCompatibleWithPack(exactVersion, minecraftVersion, loader)
              ) {
                const depProj = await fetchProject(depProjectId);
                if (depProj) {
                  const constraints = requiredConstraints.get(depProjectId) ?? [];
                  const satisfiesAll = constraints.every((c) => c.versionId === exactVersion!.id);
                  if (satisfiesAll) {
                    const updated = buildEntryFromVersion(
                      depProj,
                      exactVersion,
                      existing.installedAs,
                      existing.requiredBy,
                      false
                    );
                    resolvedMap.set(depProjectId, updated);
                    if (addedDependenciesMap.has(depProjectId)) {
                      addedDependenciesMap.set(depProjectId, updated);
                    }
                    explanations.push(
                      `Backtracked ${depProj.title} to ${exactVersion.version_number} to satisfy ${entry.title}.`
                    );
                  } else {
                    conflicts.push({
                      id: `vconflict-multi-${depProjectId}-${entry.projectId}`,
                      severity: 'error',
                      type: 'version-conflict',
                      title: `Incompatible library versions for ${depProj.title}`,
                      message: `Multiple mods require conflicting exact versions of ${depProj.title}. No single version satisfies every constraint.`,
                      affectedProjectIds: [depProjectId, entry.projectId],
                      suggestions: [
                        'Switch one of the dependent mods to a version matching the same library release.',
                        'Try changing the target Minecraft version.',
                      ],
                      verificationStatus: 'provider-declared',
                    });
                  }
                }
              } else {
                conflicts.push({
                  id: `vconflict-exact-${depProjectId}-${entry.projectId}`,
                  severity: 'error',
                  type: 'version-conflict',
                  title: `Version conflict for ${existing.title}`,
                  message: `${entry.title} requires a specific version of ${existing.title} (${dep.version_id}) that does not match ${existing.versionNumber}.`,
                  affectedProjectIds: [depProjectId, entry.projectId],
                  suggestions: [
                    `Inspect ${entry.title}'s versions tab for a release compatible with ${existing.versionNumber}.`,
                  ],
                  verificationStatus: 'provider-declared',
                });
              }
            }
          }
          continue;
        }

        // Not yet in pack — resolve and install dependency
        const depProject = await fetchProject(depProjectId);
        if (!depProject) {
          unresolvedDependencies.push({
            projectId: depProjectId,
            versionId: dep.version_id,
            fileName: dep.file_name,
            requiredByProjectId: entry.projectId,
            requiredByTitle: entry.title,
            reason: 'Required project could not be retrieved from the connected provider.',
          });
          continue;
        }

        let chosenVersion: ModVersion | null = null;
        if (
          exactVersion &&
          isVersionCompatibleWithPack(exactVersion, minecraftVersion, loader)
        ) {
          chosenVersion = exactVersion;
        } else {
          const candidates = await fetchCompatibleVersions(depProject.id);
          if (candidates.length > 0) {
            // Prefer a candidate that has no declared incompatibilities with existing pack mods
            const safeCandidate = candidates.find(
              (cand) =>
                !cand.dependencies.some(
                  (d) =>
                    d.dependency_type === 'incompatible' &&
                    d.project_id &&
                    resolvedMap.has(d.project_id)
                )
            );
            chosenVersion = safeCandidate ?? candidates[0];
          }
        }

        if (!chosenVersion) {
          unresolvedDependencies.push({
            projectId: depProject.id,
            versionId: dep.version_id,
            fileName: dep.file_name,
            requiredByProjectId: entry.projectId,
            requiredByTitle: entry.title,
            reason: `No ${loader} release of ${depProject.title} found for Minecraft ${minecraftVersion}.`,
          });
          continue;
        }

        const depEntry = buildEntryFromVersion(
          depProject,
          chosenVersion,
          'dependency',
          [entry.projectId],
          false
        );
        resolvedMap.set(depEntry.projectId, depEntry);
        addedDependenciesMap.set(depEntry.projectId, depEntry);
        explanations.push(
          `Added required dependency ${depEntry.title} (${depEntry.versionNumber}) for ${entry.title}.`
        );

        await processModDependencies(depEntry, depth + 1);
      }
    }

    visiting.delete(entry.projectId);
    visited.add(entry.projectId);
  }

  for (const mod of Array.from(existingById.values())) {
    await processModDependencies(mod, 0);
  }

  // Also check reverse incompatibilities across newly added dependencies
  const allResolved = Array.from(resolvedMap.values());
  const seenIncompatPairs = new Set<string>(
    conflicts.filter((c) => c.type === 'declared-incompatibility').map((c) => c.id)
  );
  for (const mod of allResolved) {
    for (const dep of mod.dependencies ?? []) {
      if (dep.dependency_type === 'incompatible' && dep.project_id) {
        const target = resolvedMap.get(dep.project_id);
        if (target) {
          const pairId = `incompat-${[mod.projectId, target.projectId].sort().join('-')}`;
          if (!seenIncompatPairs.has(pairId)) {
            seenIncompatPairs.add(pairId);
            conflicts.push({
              id: pairId,
              severity: 'error',
              type: 'declared-incompatibility',
              title: `${mod.title} is incompatible with ${target.title}`,
              message: `${mod.title} (${mod.versionNumber}) declares ${target.title} as incompatible.`,
              affectedProjectIds: [mod.projectId, target.projectId],
              suggestions: [
                `Remove either ${mod.title} or ${target.title} to resolve the conflict.`,
              ],
              verificationStatus: 'provider-declared',
            });
          }
        }
      }
    }
  }

  // Evaluate community compatibility rules database
  const slugAndIdList = allResolved.flatMap((m) => [m.slug, m.projectId]);
  const triggeredRules = evaluateCompatibilityRules(slugAndIdList, minecraftVersion, loader);
  for (const rule of triggeredRules) {
    conflicts.push({
      id: `rule-${rule.id}`,
      severity:
        rule.conflictType === 'incompatible' || rule.conflictType === 'crash-risk'
          ? 'error'
          : 'warning',
      type: 'community-rule',
      title: rule.title,
      message: `${rule.description} (Source: ${rule.evidenceSource})`,
      affectedProjectIds: allResolved
        .filter(
          (m) =>
            rule.projects.includes(m.slug.toLowerCase()) ||
            rule.projects.includes(m.projectId.toLowerCase())
        )
        .map((m) => m.projectId),
      suggestions: [rule.suggestedResolution],
      verificationStatus: rule.verificationStatus,
    });
  }

  // Deduplicate unresolved and optional suggestions
  for (const unres of unresolvedDependencies) {
    conflicts.push({
      id: `unres-${unres.requiredByProjectId}-${unres.projectId ?? unres.versionId ?? 'unknown'}`,
      severity: 'error',
      type: 'missing-dependency',
      title: `Missing dependency for ${unres.requiredByTitle}`,
      message: unres.reason,
      affectedProjectIds: [unres.requiredByProjectId, ...(unres.projectId ? [unres.projectId] : [])],
      suggestions: [
        'Choose a different mod version or replace the dependent mod with a compatible alternative.',
      ],
      verificationStatus: 'provider-declared',
    });
  }

  // Build dependency graph
  const conflictProjectIds = new Set(conflicts.flatMap((c) => c.affectedProjectIds));
  const edges: DependencyGraphEdge[] = [];
  const incomingCounts = new Map<string, number>();
  const nodeMap = new Map<string, DependencyGraphNode>();

  for (const mod of allResolved) {
    for (const dep of mod.dependencies ?? []) {
      if (dep.dependency_type === 'embedded') continue;
      if (!dep.project_id) continue;
      const isResolved = resolvedMap.has(dep.project_id);
      edges.push({
        from: mod.projectId,
        to: dep.project_id,
        type: dep.dependency_type,
        resolved: isResolved,
        constraintVersionId: dep.version_id,
      });
      if (dep.dependency_type === 'required') {
        incomingCounts.set(dep.project_id, (incomingCounts.get(dep.project_id) ?? 0) + 1);
      }
      if (!isResolved && dep.dependency_type === 'required' && !nodeMap.has(dep.project_id)) {
        nodeMap.set(dep.project_id, {
          id: dep.project_id,
          title: dep.project_id,
          slug: dep.project_id,
          versionNumber: dep.version_id ?? 'unresolved',
          role: 'unresolved',
          requiredByCount: 1,
          dependsOnCount: 0,
          orphaned: false,
        });
      }
    }
  }

  for (const mod of allResolved) {
    const reqCount = incomingCounts.get(mod.projectId) ?? 0;
    const isOrphaned = mod.installedAs === 'dependency' && reqCount === 0;
    const hasConflict = conflictProjectIds.has(mod.projectId);
    const updatedMod: PackModEntry = {
      ...mod,
      compatibilityStatus: hasConflict
        ? conflicts.some(
            (c) => c.severity === 'error' && c.affectedProjectIds.includes(mod.projectId)
          )
          ? 'known-conflict'
          : 'metadata-compatible'
        : 'metadata-compatible',
    };
    resolvedMap.set(mod.projectId, updatedMod);
    nodeMap.set(mod.projectId, {
      id: mod.projectId,
      title: mod.title,
      slug: mod.slug,
      versionNumber: mod.versionNumber,
      role: hasConflict
        ? 'conflict'
        : mod.installedAs === 'optimization'
        ? 'optimization'
        : mod.installedAs === 'dependency'
        ? 'dependency'
        : 'user',
      requiredByCount: reqCount,
      dependsOnCount: (mod.dependencies ?? []).filter(
        (d) => d.dependency_type === 'required' && d.project_id
      ).length,
      orphaned: isOrphaned,
    });
  }

  // Overall status
  const hasErrors = conflicts.some((c) => c.severity === 'error');
  const status: CompatibilityStatus =
    unresolvedDependencies.length > 0 && !conflicts.some((c) => c.type === 'declared-incompatibility')
      ? 'unresolved'
      : hasErrors
      ? 'known-conflict'
      : 'metadata-compatible';

  // Deduplicate optional suggestions
  const seenOpt = new Set<string>();
  const uniqueOptional = optionalSuggestions.filter((item) => {
    if (resolvedMap.has(item.projectId) || seenOpt.has(item.projectId)) return false;
    seenOpt.add(item.projectId);
    return true;
  });

  if (explanations.length === 0 && !hasErrors) {
    explanations.push(
      `All ${allResolved.length} active projects satisfy declared metadata constraints for Minecraft ${minecraftVersion} (${loader}). Metadata compatibility does not guarantee runtime startup without testing.`
    );
  }

  return {
    status,
    resolvedMods: Array.from(resolvedMap.values()),
    addedDependencies: Array.from(addedDependenciesMap.values()),
    optionalSuggestions: uniqueOptional.slice(0, 12),
    conflicts,
    unresolvedDependencies,
    graph: {
      nodes: Array.from(nodeMap.values()),
      edges,
    },
    explanations,
    backtracksUsed,
    resolvedAt: new Date().toISOString(),
  };
}
