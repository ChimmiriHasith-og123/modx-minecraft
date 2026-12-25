import React, { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  X,
  Download,
  Heart,
  ExternalLink,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  Pin,
  Scale,
  Users,
  ShieldCheck,
  AlertTriangle,
  Info,
  BookOpen,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Play,
} from 'lucide-react';
import {
  getUnifiedProjectVersions,
  getUnifiedProjectWithTeam,
  getProjectsBatch,
} from '../lib/modrinthClient.ts';
import { buildModHowToPlay } from '../../packages/core/knowledge.ts';
import { evaluateCompatibilityRules } from '../../packages/core/compatibilityDb.ts';
import { buildModxConnectDeepLink } from '../../packages/core/connect.ts';
import type {
  ModProjectDetail,
  ModProjectSummary,
  ModVersion,
  TeamMember,
} from '../../packages/core/schemas.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { FamiliarityLevel } from '../lib/storage.ts';
import {
  formatBytes,
  formatDownloads,
  formatRelativeDate,
  formatShortDate,
  isSafeExternalUrl,
} from '../lib/format.ts';
import { Button, CompatibilityText, ErrorBanner, ModIcon } from './UI.tsx';

type DetailTab =
  | 'overview'
  | 'how-to-play'
  | 'gallery'
  | 'versions'
  | 'dependencies'
  | 'creator'
  | 'community'
  | 'compatibility';

const FAMILIARITY_OPTIONS: Array<{ value: FamiliarityLevel; label: string }> = [
  { value: 'never-played', label: 'Never played' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'familiar', label: 'Familiar' },
  { value: 'experienced', label: 'Experienced' },
  { value: 'mastered', label: 'Mastered' },
  { value: 'not-interested', label: 'Not interested' },
];

export const ModDetailModal: React.FC = () => {
  const {
    detailProjectId,
    closeProjectDetail,
    modpacks,
    selectedPack,
    selectPack,
    favorites,
    toggleFavorite,
    addProjectToPack,
    openAddDrawer,
    compareProjectIds,
    toggleCompareProject,
    openProjectDetail,
    recall,
    recordRecallEvent,
    setRecallFamiliarity,
    setRecallNote,
    preferences,
    pushToast,
  } = useWorkspace();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<ModProjectDetail | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [versions, setVersions] = useState<ModVersion[]>([]);
  const [depProjects, setDepProjects] = useState<Record<string, ModProjectSummary>>({});
  const [verLoaderFilter, setVerLoaderFilter] = useState<string>('all');
  const [verMcFilter, setVerMcFilter] = useState<string>('all');
  const [addingVersionId, setAddingVersionId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const [guideMode, setGuideMode] = useState<'beginner' | 'experienced'>(preferences.guideLevel);
  const [revealSpoilers, setRevealSpoilers] = useState(!preferences.guideSpoilerProtection);

  // Keyboard handling: Escape closes lightbox/modal, Arrow keys navigate gallery
  useEffect(() => {
    if (!detailProjectId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (galleryIndex !== null) {
          setGalleryIndex(null);
        } else {
          closeProjectDetail();
        }
      } else if (galleryIndex !== null && project && project.gallery.length > 0) {
        if (e.key === 'ArrowRight') {
          setGalleryIndex((idx) => (idx === null ? null : (idx + 1) % project.gallery.length));
        } else if (e.key === 'ArrowLeft') {
          setGalleryIndex((idx) =>
            idx === null ? null : (idx - 1 + project.gallery.length) % project.gallery.length
          );
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailProjectId, galleryIndex, project, closeProjectDetail]);

  useEffect(() => {
    if (!detailProjectId) return;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setTab('overview');
    setGalleryIndex(null);

    Promise.all([
      getUnifiedProjectWithTeam(detailProjectId, controller.signal),
      getUnifiedProjectVersions(detailProjectId, { signal: controller.signal }),
    ])
      .then(async ([detailRes, verList]) => {
        if (!active) return;
        setProject(detailRes.project);
        setMembers(detailRes.members);
        setVersions(verList);

        recordRecallEvent(
          {
            id: detailRes.project.id,
            slug: detailRes.project.slug,
            title: detailRes.project.title,
            author: detailRes.project.author,
            iconUrl: detailRes.project.icon_url,
            provider: detailRes.project.provider,
          },
          'viewed'
        );

        const rec =
          (selectedPack &&
            verList.find(
              (v) =>
                v.game_versions.includes(selectedPack.minecraftVersion) &&
                (detailRes.project.project_type === 'resourcepack' ||
                  detailRes.project.project_type === 'shader' ||
                  v.loaders.map((l) => l.toLowerCase()).includes(selectedPack.loader))
            )) ||
          verList[0];

        const depIds = Array.from(
          new Set(
            (rec?.dependencies ?? [])
              .map((d) => d.project_id)
              .filter((id): id is string => Boolean(id && !id.startsWith('cf:')))
          )
        ).slice(0, 20);
        if (depIds.length > 0) {
          const list = await getProjectsBatch(depIds).catch(() => []);
          if (!active) return;
          const map: Record<string, ModProjectSummary> = {};
          for (const p of list) map[p.id] = p;
          setDepProjects(map);
        } else {
          setDepProjects({});
        }
      })
      .catch((err) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setError(err instanceof Error ? err.message : 'Unable to load project details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [detailProjectId, selectedPack?.minecraftVersion, selectedPack?.loader]);

  const recommendedVersion = useMemo(() => {
    if (!project || versions.length === 0) return null;
    if (selectedPack) {
      const exact = versions.filter(
        (v) =>
          v.game_versions.includes(selectedPack.minecraftVersion) &&
          (project.project_type === 'resourcepack' ||
            project.project_type === 'shader' ||
            v.loaders.map((l) => l.toLowerCase()).includes(selectedPack.loader))
      );
      if (exact.length > 0) return exact.find((v) => v.version_type === 'release') ?? exact[0];
    }
    return versions.find((v) => v.version_type === 'release') ?? versions[0];
  }, [project, versions, selectedPack]);

  const compatCheck = useMemo(() => {
    if (!project || !selectedPack) {
      return { status: 'unresolved' as const, reasons: ['Select or create a modpack to run full compatibility checks.'] };
    }
    const isAsset = project.project_type === 'resourcepack' || project.project_type === 'shader';
    const matchingVersion = versions.find(
      (v) =>
        v.game_versions.includes(selectedPack.minecraftVersion) &&
        (isAsset || v.loaders.map((l) => l.toLowerCase()).includes(selectedPack.loader))
    );
    const reasons: string[] = [];
    if (!matchingVersion) {
      reasons.push(
        `No release declares Minecraft ${selectedPack.minecraftVersion}${isAsset ? '' : ` with ${selectedPack.loader}`}.`
      );
      return { status: 'known-conflict' as const, reasons };
    }
    const packIds = new Set(selectedPack.mods.map((m) => m.projectId));
    const packSlugs = new Set(selectedPack.mods.map((m) => m.slug.toLowerCase()));
    const incompatibleDeps = matchingVersion.dependencies.filter(
      (d) => d.dependency_type === 'incompatible' && d.project_id && packIds.has(d.project_id)
    );
    if (incompatibleDeps.length > 0) {
      reasons.push(`Declares direct incompatibility with ${incompatibleDeps.length} mod(s) in "${selectedPack.name}".`);
      return { status: 'known-conflict' as const, reasons };
    }
    const ruleHits = evaluateCompatibilityRules(
      [...selectedPack.mods.map((m) => m.slug), project.slug],
      selectedPack.minecraftVersion,
      selectedPack.loader
    ).filter((r) => r.conflictType === 'incompatible' && r.projects.some((p) => p.toLowerCase() === project.slug.toLowerCase()));
    if (ruleHits.length > 0) {
      for (const hit of ruleHits) reasons.push(`${hit.title}: ${hit.suggestedResolution}`);
      return { status: 'known-conflict' as const, reasons };
    }
    reasons.push(
      `Release ${matchingVersion.version_number} declares compatibility with Minecraft ${selectedPack.minecraftVersion}${isAsset ? '' : ` and ${selectedPack.loader}`}.`
    );
    return { status: 'metadata-compatible' as const, reasons };
  }, [project, selectedPack, versions]);

  const howToPlay = useMemo(() => {
    if (!project) return null;
    return buildModHowToPlay(
      project,
      selectedPack
        ? {
            minecraftVersion: selectedPack.minecraftVersion,
            loader: selectedPack.loader,
            existingMods: selectedPack.mods,
          }
        : undefined
    );
  }, [project, selectedPack]);

  const filteredVersions = useMemo(() => {
    return versions.filter((v) => {
      if (verLoaderFilter !== 'all' && !v.loaders.includes(verLoaderFilter)) return false;
      if (verMcFilter !== 'all' && !v.game_versions.includes(verMcFilter)) return false;
      return true;
    });
  }, [versions, verLoaderFilter, verMcFilter]);

  const mcOptions = useMemo(() => {
    const s = new Set<string>();
    for (const v of versions) for (const gv of v.game_versions) s.add(gv);
    return Array.from(s).slice(0, 30);
  }, [versions]);

  if (!detailProjectId) return null;

  const isFav = project ? favorites.includes(project.id) : false;
  const isComparing = project ? compareProjectIds.includes(project.id) : false;
  const installedEntry = project ? selectedPack?.mods.find((m) => m.projectId === project.id) : undefined;
  const recallEntry = project ? recall[project.id] : undefined;
  const officialUrl =
    project?.externalUrl && isSafeExternalUrl(project.externalUrl)
      ? project.externalUrl
      : project?.provider === 'modrinth'
      ? `https://modrinth.com/${project.project_type}/${project.slug}`
      : undefined;

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'how-to-play', label: 'How to Play' },
    { id: 'gallery', label: `Gallery (${project?.gallery.length ?? 0})` },
    { id: 'versions', label: `Versions (${versions.length})` },
    { id: 'dependencies', label: 'Dependencies' },
    { id: 'creator', label: 'Creator' },
    { id: 'community', label: 'Reviews' },
    { id: 'compatibility', label: 'Compatibility' },
  ];

  const handleInstallVersion = async (version?: ModVersion) => {
    if (!project) return;
    setAddingVersionId(version?.id ?? 'auto');
    await addProjectToPack(selectedPack?.id ?? null, project, version, { resolveDeps: true });
    setAddingVersionId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Project details"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeProjectDetail();
      }}
    >
      <div className="w-full max-w-4xl h-full bg-[var(--bg)] border-l border-[var(--border)] flex flex-col shadow-2xl animate-[modx-drawer-in_180ms_ease-out]">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[var(--border)] bg-[var(--sidebar)] shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-xs text-[var(--text-muted)]">
            <span className={project?.provider === 'curseforge' ? 'text-amber-500 font-medium' : 'text-[var(--accent)] font-medium'}>
              {project?.provider === 'curseforge' ? 'CurseForge' : 'Modrinth'}
            </span>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--text-secondary)] truncate">{project?.title ?? 'Loading...'}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {officialUrl && (
              <a
                href={officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] rounded-md hover:bg-[var(--elevated)]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Official page</span>
              </a>
            )}
            <button
              type="button"
              onClick={closeProjectDetail}
              className="h-8 w-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              aria-label="Close details"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          {loading && (
            <div className="space-y-4 animate-pulse">
              <div className="flex gap-4">
                <div className="w-20 h-20 rounded-lg bg-[var(--elevated)]" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-6 w-1/2 rounded bg-[var(--elevated)]" />
                  <div className="h-4 w-3/4 rounded bg-[var(--elevated)]" />
                  <div className="h-3 w-1/3 rounded bg-[var(--elevated)]" />
                </div>
              </div>
              <div className="h-10 w-full rounded bg-[var(--elevated)]" />
              <div className="h-48 w-full rounded bg-[var(--elevated)]" />
            </div>
          )}

          {error && <ErrorBanner message={error} onRetry={() => openProjectDetail(detailProjectId)} />}

          {!loading && !error && project && (
            <>
              {/* Header */}
              <div className="flex flex-col sm:flex-row gap-4 sm:items-start justify-between">
                <div className="flex gap-4 min-w-0">
                  <ModIcon src={project.icon_url} alt={project.title} size="xl" />
                  <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text)]">
                      {project.title}
                    </h1>
                    <p className="text-sm text-[var(--text-secondary)] mt-1 leading-snug">
                      {project.description}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                      <span>by {project.author}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDownloads(project.downloads)} downloads</span>
                      {project.follows > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatDownloads(project.follows)} followers</span>
                        </>
                      )}
                      {project.updated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Updated {formatRelativeDate(project.updated)}</span>
                        </>
                      )}
                      {project.license_id && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{project.license_id}</span>
                        </>
                      )}
                    </div>
                    <div className="mt-1.5 text-xs text-[var(--text-muted)]">
                      Loaders: {(project.loaders ?? []).join(', ') || 'See versions'}
                      {' · '}
                      Client: {project.client_side} · Server: {project.server_side}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-stretch gap-2 shrink-0 sm:w-56">
                  {modpacks.length > 0 && (
                    <select
                      value={selectedPack?.id ?? ''}
                      onChange={(e) => selectPack(e.target.value || null)}
                      aria-label="Target modpack"
                      className="h-8 px-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                    >
                      {modpacks.map((p) => (
                        <option key={p.id} value={p.id}>
                          Pack: {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openAddDrawer(project)}
                  >
                    {installedEntry ? (
                      <>
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Manage in pack
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        {selectedPack ? 'Add with preview' : 'Create pack & add'}
                      </>
                    )}
                  </Button>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => toggleFavorite(project.id)}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-[var(--error)] text-[var(--error)]' : ''}`} />
                      {isFav ? 'Saved' : 'Save'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => toggleCompareProject(project.id)}
                    >
                      <Scale className="w-3.5 h-3.5" />
                      {isComparing ? 'Selected' : 'Compare'}
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const mc = selectedPack?.minecraftVersion ?? recommendedVersion?.game_versions[0] ?? '1.21.1';
                      const rawLoader = selectedPack?.loader ?? recommendedVersion?.loaders[0]?.toLowerCase() ?? 'fabric';
                      const loader = (['fabric', 'forge', 'neoforge', 'quilt'].includes(rawLoader) ? rawLoader : 'fabric') as 'fabric' | 'forge' | 'neoforge' | 'quilt';
                      try {
                        const uri = buildModxConnectDeepLink({
                          action: 'install',
                          projectId: project.id,
                          name: project.title,
                          minecraftVersion: mc,
                          loader,
                        });
                        const a = document.createElement('a');
                        a.href = uri;
                        a.style.display = 'none';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        pushToast(
                          'Attempted MODX Connect handoff',
                          'info',
                          'Browser cannot verify if Connect is installed. Use "Add with preview" + .mrpack export as a fallback.'
                        );
                      } catch {
                        pushToast('Could not construct Connect link', 'error');
                      }
                    }}
                  >
                    <Play className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Install with Connect
                  </Button>
                </div>
              </div>

              {/* Recall quick bar */}
              {preferences.recallEnabled && recallEntry && (
                <div className="mt-4 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] shrink-0">
                    Your recall
                  </span>
                  <select
                    value={recallEntry.familiarity ?? ''}
                    onChange={(e) =>
                      setRecallFamiliarity(
                        project.id,
                        (e.target.value || undefined) as FamiliarityLevel | undefined
                      )
                    }
                    className="h-8 px-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    <option value="">Set familiarity…</option>
                    {FAMILIARITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={recallEntry.note ?? ''}
                    onChange={(e) => setRecallNote(project.id, e.target.value)}
                    placeholder="Personal note (stored locally)…"
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              )}

              {project.distributionRestricted && (
                <div className="mt-4 p-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] text-xs text-[var(--text-secondary)] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[var(--text)]">Direct download restricted by creator/provider.</strong>{' '}
                    You can still track this project inside your pack metadata and open its official page to download manually.
                  </div>
                </div>
              )}

              {/* Tabs */}
              <div className="mt-6 flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] pb-0">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      tab === t.id
                        ? 'border-[var(--accent)] text-[var(--text)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              <div className="mt-5">
                {tab === 'overview' && (
                  <div className="modx-prose">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        a: ({ href, children }) =>
                          isSafeExternalUrl(href) ? (
                            <a href={href} target="_blank" rel="noopener noreferrer">
                              {children}
                            </a>
                          ) : (
                            <span>{children}</span>
                          ),
                        img: ({ src, alt }) =>
                          isSafeExternalUrl(src) ? (
                            <img src={src} alt={alt ?? ''} loading="lazy" referrerPolicy="no-referrer" />
                          ) : null,
                      }}
                    >
                      {project.body || project.description}
                    </ReactMarkdown>
                  </div>
                )}

                {tab === 'how-to-play' && howToPlay && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center gap-2 text-xs">
                        <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                        <span className="font-semibold text-[var(--text)]">Metadata-grounded starter guide</span>
                        <span className="text-[var(--text-muted)]">· {howToPlay.verificationLabel}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setGuideMode((m) => (m === 'beginner' ? 'experienced' : 'beginner'))}
                          className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                        >
                          Mode: {guideMode === 'beginner' ? 'Beginner' : 'Experienced'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRevealSpoilers((s) => !s)}
                          className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {revealSpoilers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          {revealSpoilers ? 'Spoilers shown' : 'Spoilers hidden'}
                        </button>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-2">
                        <h3 className="text-sm font-semibold text-[var(--text)]">What it does</h3>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{howToPlay.whatItDoes}</p>
                        <h4 className="text-xs font-semibold text-[var(--text)] pt-2">Why install it</h4>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{howToPlay.whyInstall}</p>
                      </div>
                      <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-2">
                        <h3 className="text-sm font-semibold text-[var(--text)]">
                          {guideMode === 'beginner' ? 'Beginner orientation' : 'Experienced notes'}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {guideMode === 'beginner'
                            ? howToPlay.beginnerIntro
                            : howToPlay.advancedNotes.join(' ')}
                        </p>
                        <h4 className="text-xs font-semibold text-[var(--text)] pt-2">Multiplayer behavior</h4>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{howToPlay.multiplayerNote}</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
                      <h3 className="text-sm font-semibold text-[var(--text)] mb-2">Starting requirements</h3>
                      <ul className="list-disc pl-5 space-y-1 text-xs text-[var(--text-secondary)]">
                        {howToPlay.startingRequirements.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
                      <h3 className="text-sm font-semibold text-[var(--text)] mb-2">Common mistakes to avoid</h3>
                      <ul className="list-disc pl-5 space-y-1 text-xs text-[var(--text-secondary)]">
                        {howToPlay.commonMistakes.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    </div>

                    {howToPlay.spoilerNote && (
                      <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--elevated)]/40 text-xs text-[var(--text-secondary)]">
                        {revealSpoilers ? howToPlay.spoilerNote : 'Optional spoiler tip hidden. Toggle "Spoilers hidden" above to reveal.'}
                      </div>
                    )}

                    {howToPlay.officialLinks.length > 0 && (
                      <div className="flex flex-wrap gap-3 text-xs">
                        {howToPlay.officialLinks.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                          >
                            {link.label} <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-[var(--text-muted)] italic">{howToPlay.uncertainNotice}</p>
                  </div>
                )}

                {tab === 'gallery' && (
                  <div>
                    {project.gallery.length === 0 ? (
                      <p className="text-sm text-[var(--text-muted)] py-8 text-center">
                        This creator has not uploaded gallery screenshots on this provider.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {project.gallery.map((item, idx) => (
                          <button
                            key={item.url}
                            type="button"
                            onClick={() => setGalleryIndex(idx)}
                            className="group text-left rounded-lg overflow-hidden border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                          >
                            <img
                              src={item.url}
                              alt={item.title ?? project.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full aspect-video object-cover bg-[var(--elevated)]"
                            />
                            {(item.title || item.description) && (
                              <div className="p-3">
                                {item.title && <p className="text-sm font-medium text-[var(--text)]">{item.title}</p>}
                                {item.description && (
                                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'versions' && (
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                      <select
                        value={verLoaderFilter}
                        onChange={(e) => setVerLoaderFilter(e.target.value)}
                        className="h-8 px-2.5 text-xs rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      >
                        <option value="all">All loaders</option>
                        <option value="fabric">Fabric</option>
                        <option value="neoforge">NeoForge</option>
                        <option value="forge">Forge</option>
                        <option value="quilt">Quilt</option>
                      </select>
                      <select
                        value={verMcFilter}
                        onChange={(e) => setVerMcFilter(e.target.value)}
                        className="h-8 px-2.5 text-xs rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      >
                        <option value="all">All MC versions</option>
                        {mcOptions.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-[var(--text-muted)] ml-auto tabular-nums">
                        Showing {filteredVersions.length} of {versions.length}
                      </span>
                    </div>

                    <div className="overflow-x-auto border border-[var(--border)] rounded-lg bg-[var(--surface)]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                            <th className="py-2.5 px-3 font-medium">Version</th>
                            <th className="py-2.5 px-3 font-medium">Loaders</th>
                            <th className="py-2.5 px-3 font-medium">Minecraft</th>
                            <th className="py-2.5 px-3 font-medium">Published</th>
                            <th className="py-2.5 px-3 font-medium text-right">Size</th>
                            <th className="py-2.5 px-3 font-medium text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {filteredVersions.slice(0, 60).map((ver) => {
                            const primaryFile = ver.files.find((f) => f.primary) ?? ver.files[0];
                            const matchesPack = Boolean(
                              selectedPack &&
                                ver.game_versions.includes(selectedPack.minecraftVersion) &&
                                (project.project_type === 'resourcepack' ||
                                  project.project_type === 'shader' ||
                                  ver.loaders.map((l) => l.toLowerCase()).includes(selectedPack.loader))
                            );
                            const isPinnedInstalled = installedEntry?.versionId === ver.id;
                            return (
                              <tr
                                key={ver.id}
                                className={`hover:bg-[var(--elevated)]/60 ${
                                  matchesPack ? 'bg-[var(--accent-soft)]/40' : ''
                                }`}
                              >
                                <td className="py-2.5 px-3">
                                  <div className="font-mono font-medium text-[var(--text)]">
                                    {ver.version_number}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-muted)]">
                                    {ver.version_type}
                                    {matchesPack && ' · matches selected pack'}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                                  {ver.loaders.join(', ')}
                                </td>
                                <td className="py-2.5 px-3 text-[var(--text-secondary)] font-mono">
                                  {ver.game_versions.slice(0, 3).join(', ')}
                                  {ver.game_versions.length > 3 ? ` +${ver.game_versions.length - 3}` : ''}
                                </td>
                                <td className="py-2.5 px-3 text-[var(--text-muted)] tabular-nums">
                                  {ver.date_published ? formatShortDate(ver.date_published) : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right text-[var(--text-secondary)] tabular-nums">
                                  {formatBytes(primaryFile?.size ?? 0)}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <Button
                                    size="sm"
                                    variant={isPinnedInstalled ? 'secondary' : 'ghost'}
                                    loading={addingVersionId === ver.id}
                                    onClick={() => handleInstallVersion(ver)}
                                  >
                                    {isPinnedInstalled ? (
                                      <>
                                        <Pin className="w-3 h-3 text-[var(--accent)]" />
                                        Pinned
                                      </>
                                    ) : (
                                      <>
                                        <Download className="w-3 h-3" />
                                        Use
                                      </>
                                    )}
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {tab === 'dependencies' && (
                  <div className="space-y-4">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Inspecting declared dependencies for{' '}
                      <span className="font-mono text-[var(--text)]">
                        {recommendedVersion?.version_number ?? 'latest release'}
                      </span>
                      .
                    </p>
                    {(recommendedVersion?.dependencies ?? []).length === 0 ? (
                      <p className="text-sm text-[var(--text-muted)] py-6">
                        No dependencies or incompatibilities declared on this version.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)]">
                        {(recommendedVersion?.dependencies ?? []).map((dep, idx) => {
                          const meta = dep.project_id ? depProjects[dep.project_id] : undefined;
                          const installed = dep.project_id
                            ? selectedPack?.mods.some((m) => m.projectId === dep.project_id)
                            : false;
                          return (
                            <div
                              key={`${dep.project_id ?? dep.file_name ?? idx}`}
                              className="flex items-center justify-between gap-3 p-3.5"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <ModIcon src={meta?.icon_url} alt={meta?.title ?? 'Dependency'} size="sm" />
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    disabled={!dep.project_id}
                                    onClick={() => dep.project_id && openProjectDetail(dep.project_id)}
                                    className="text-sm font-medium text-[var(--text)] hover:text-[var(--accent)] truncate block cursor-pointer disabled:cursor-default"
                                  >
                                    {meta?.title ?? dep.file_name ?? dep.project_id ?? 'Unknown dependency'}
                                  </button>
                                  <div className="text-xs text-[var(--text-muted)]">
                                    {dep.dependency_type}
                                    {dep.version_id ? ` · requires version ${dep.version_id}` : ''}
                                  </div>
                                </div>
                              </div>
                              <div className="text-xs shrink-0">
                                {dep.dependency_type === 'incompatible' ? (
                                  <span className="text-[var(--error)] inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Incompatible
                                  </span>
                                ) : installed ? (
                                  <span className="text-[var(--accent)] inline-flex items-center gap-1">
                                    <Check className="w-3.5 h-3.5" /> In pack
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)]">Not installed</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'creator' && (
                  <div className="space-y-4">
                    <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)]">
                      {members.length === 0 ? (
                        <div className="p-4 text-sm text-[var(--text-secondary)]">
                          Creator: {project.author}
                        </div>
                      ) : (
                        members.map((m) => (
                          <div key={m.user.id} className="flex items-center gap-3 p-3.5">
                            {m.user.avatar_url ? (
                              <img
                                src={m.user.avatar_url}
                                alt={m.user.username}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-md object-cover border border-[var(--border-subtle)]"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-md bg-[var(--elevated)] flex items-center justify-center text-[var(--text-muted)]">
                                <Users className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-[var(--text)]">
                                {m.user.name || m.user.username}
                              </div>
                              <div className="text-xs text-[var(--text-muted)]">
                                {m.role}{m.is_owner ? ' · Owner' : ''}
                              </div>
                            </div>
                            {project.provider === 'modrinth' && (
                              <a
                                href={`https://modrinth.com/user/${m.user.username}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-[var(--accent)] hover:underline shrink-0"
                              >
                                Profile
                              </a>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs">
                      {isSafeExternalUrl(project.source_url) && (
                        <a href={project.source_url!} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                          Source code <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {isSafeExternalUrl(project.issues_url) && (
                        <a href={project.issues_url!} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                          Issue tracker <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {isSafeExternalUrl(project.wiki_url) && (
                        <a href={project.wiki_url!} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                          Wiki <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {isSafeExternalUrl(project.discord_url) && (
                        <a href={project.discord_url!} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                          Discord <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {project.donation_urls?.filter((d) => isSafeExternalUrl(d.url)).map((d) => (
                        <a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                          Support ({d.platform}) <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'community' && (
                  <div className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
                      <Info className="w-4 h-4 text-[var(--info)]" />
                      Provider reviews unavailable
                    </div>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      Neither Modrinth nor CurseForge exposes public verified user review feeds through these API endpoints.
                      MODX never fabricates community reviews, ratings, or download counts.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      You can inspect verified source code, issue trackers, and compatibility rules via the Creator and Compatibility tabs.
                    </p>
                  </div>
                )}

                {tab === 'compatibility' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--text)] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
                          Selected pack check
                        </span>
                        <CompatibilityText status={compatCheck.status} />
                      </div>
                      <ul className="space-y-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {compatCheck.reasons.map((r, i) => (
                          <li key={i}>• {r}</li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-[var(--text-muted)] pt-1">
                        Metadata compatibility verifies declared loader, version, dependency, and known-conflict rules — it does not guarantee crash-free runtime startup.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
                        <div className="text-[var(--text-muted)] mb-1">Client environment</div>
                        <div className="text-sm font-medium text-[var(--text)]">{project.client_side}</div>
                      </div>
                      <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
                        <div className="text-[var(--text-muted)] mb-1">Server environment</div>
                        <div className="text-sm font-medium text-[var(--text)]">{project.server_side}</div>
                      </div>
                      <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
                        <div className="text-[var(--text-muted)] mb-1">Published</div>
                        <div className="text-sm font-medium text-[var(--text)] tabular-nums">
                          {project.published ? formatShortDate(project.published) : '—'}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
                        <div className="text-[var(--text-muted)] mb-1">License</div>
                        <div className="text-sm font-medium text-[var(--text)]">
                          {project.license_name || project.license_id || 'Unspecified'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Fullscreen gallery lightbox */}
      {galleryIndex !== null && project && project.gallery[galleryIndex] && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setGalleryIndex(null)}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setGalleryIndex((galleryIndex - 1 + project.gallery.length) % project.gallery.length);
            }}
            className="absolute left-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <img
            src={project.gallery[galleryIndex].url}
            alt={project.gallery[galleryIndex].title ?? project.title}
            className="max-h-[85vh] max-w-[90vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setGalleryIndex((galleryIndex + 1) % project.gallery.length);
            }}
            className="absolute right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Next image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => setGalleryIndex(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Close gallery"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};
