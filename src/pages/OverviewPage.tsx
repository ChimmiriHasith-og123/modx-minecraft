import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Compass,
  Plus,
  Stethoscope,
  ArrowRight,
  AlertTriangle,
  BookOpen,
  Clock,
  Heart,
  Library,
  PlayCircle,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { searchUnified, getProjectsBatch, type UnifiedSearchResponse } from '../lib/modrinthClient.ts';
import type { ModProjectSummary } from '../../packages/core/schemas.ts';
import { formatRelativeDate, formatBytes } from '../lib/format.ts';
import { ModCard } from '../components/ModCard.tsx';
import { OgMascot } from '../components/OgMascot.tsx';
import { Button, CompatibilityText, EmptyState, ErrorBanner, ModIcon, SectionHeader, SkeletonCard } from '../components/UI.tsx';

export const OverviewPage: React.FC = () => {
  const {
    modpacks,
    selectedPack,
    favorites,
    recentVisited,
    completedObjectives,
    aiDraftPrompt,
    recentActivity,
    downloadHistory,
    preferences,
    updatePreferences,
    setRoute,
    setCreatePackOpen,
    selectPack,
    openProjectDetail,
  } = useWorkspace();

  const [popular, setPopular] = useState<ModProjectSummary[]>([]);
  const [recentUpdated, setRecentUpdated] = useState<ModProjectSummary[]>([]);
  const [favProjects, setFavProjects] = useState<ModProjectSummary[]>([]);
  const [providerMeta, setProviderMeta] = useState<UnifiedSearchResponse['providers']>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = () => {
    setLoading(true);
    setError(null);
    Promise.all([
      searchUnified({
        provider: 'all',
        projectType: 'mod',
        index: 'downloads',
        limit: 6,
        loader: preferences.gameplayGenres.length > 0 ? preferences.defaultLoader : undefined,
      }),
      searchUnified({ provider: 'all', projectType: 'mod', index: 'updated', limit: 4 }),
    ])
      .then(([popRes, updRes]) => {
        setPopular(popRes.hits);
        setRecentUpdated(updRes.hits);
        setProviderMeta(popRes.providers ?? updRes.providers);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to reach mod catalog.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadFeed();
  }, []);

  useEffect(() => {
    if (favorites.length === 0) {
      setFavProjects([]);
      return;
    }
    getProjectsBatch(favorites.slice(0, 4))
      .then(setFavProjects)
      .catch(() => {});
  }, [favorites]);

  const attentionPacks = modpacks.filter(
    (p) => p.validationStatus === 'known-conflict' || p.validationStatus === 'unresolved'
  );

  const activeObjectivesDone = selectedPack
    ? (completedObjectives[selectedPack.id] ?? []).length
    : 0;

  // Determine a validated, real resumable target (never show if empty or dismissed)
  const resumeTarget = (() => {
    if (selectedPack && selectedPack.mods.length > 0 && modpacks.some((p) => p.id === selectedPack.id)) {
      const id = `pack:${selectedPack.id}:${selectedPack.updatedAt}`;
      if (preferences.dismissedResumeId !== id) {
        return {
          id,
          title: selectedPack.name,
          subtitle: `Continue editing · ${selectedPack.minecraftVersion} · ${selectedPack.loader} · ${selectedPack.mods.length} mod${selectedPack.mods.length === 1 ? '' : 's'}`,
          actionLabel: 'Open in Studio',
          onResume: () => {
            selectPack(selectedPack.id);
            setRoute('modpacks');
          },
        };
      }
    }
    if (aiDraftPrompt.trim().length >= 8) {
      const id = `ai:${aiDraftPrompt.trim().slice(0, 48)}`;
      if (preferences.dismissedResumeId !== id) {
        return {
          id,
          title: 'Saved AI modpack draft',
          subtitle: aiDraftPrompt.trim(),
          actionLabel: 'Resume draft',
          onResume: () => setRoute('ai-builder'),
        };
      }
    }
    if (selectedPack && activeObjectivesDone > 0 && modpacks.some((p) => p.id === selectedPack.id)) {
      const id = `guide:${selectedPack.id}:${activeObjectivesDone}`;
      if (preferences.dismissedResumeId !== id) {
        return {
          id,
          title: `${selectedPack.name} Journey`,
          subtitle: `${activeObjectivesDone} objective${activeObjectivesDone === 1 ? '' : 's'} completed`,
          actionLabel: 'Continue guide',
          onResume: () => {
            selectPack(selectedPack.id);
            setRoute('guide');
          },
        };
      }
    }
    return null;
  })();

  return (
    <div className="space-y-8">
      {/* Compact Editorial Banner */}
      <section className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] min-h-[210px] flex items-end">
        <img
          src="/src/assets/images/modx_hero_landscape_1798125050393.jpg"
          alt="Twilight alpine landscape"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D1012]/95 via-[#0D1012]/72 to-[#0D1012]/32" />
        <div className="relative z-10 p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 w-full">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F4F3] text-balance">
              {preferences.displayName.trim()
                ? `Welcome back, ${preferences.displayName.trim()}.`
                : 'Minecraft modding. Without limits.'}
            </h1>
            <p className="mt-2 text-sm text-[#C3CED2] max-w-xl leading-relaxed">
              Discover live Modrinth and CurseForge projects, resolve recursive dependencies deterministically,
              diagnose crash logs locally, and export reproducible <span className="font-mono">.mrpack</span> archives.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="primary" onClick={() => setRoute('ai-builder')}>
              <Sparkles className="w-4 h-4" />
              AI Builder
            </Button>
            <Button
              variant="secondary"
              className="!bg-[#171C20]/90 !text-[#F0F4F3] !border-[#293138] hover:!bg-[#1D2328]"
              onClick={() => setRoute('explore')}
            >
              <Compass className="w-4 h-4" />
              Explore mods
            </Button>
            <Button
              variant="secondary"
              className="!bg-[#171C20]/90 !text-[#F0F4F3] !border-[#293138] hover:!bg-[#1D2328]"
              onClick={() => setRoute('guide')}
            >
              <BookOpen className="w-4 h-4" />
              Guide
            </Button>
            <Button
              variant="secondary"
              className="!bg-[#171C20]/90 !text-[#F0F4F3] !border-[#293138] hover:!bg-[#1D2328]"
              onClick={() => setRoute('my-mods')}
            >
              <Library className="w-4 h-4" />
              My Mods
            </Button>
            <Button
              variant="secondary"
              className="!bg-[#171C20]/90 !text-[#F0F4F3] !border-[#293138] hover:!bg-[#1D2328]"
              onClick={() => setRoute('doctor')}
            >
              <Stethoscope className="w-4 h-4" />
              Doctor
            </Button>
          </div>
        </div>
      </section>

      {/* Validated, Dismissible Continue Where You Left Off */}
      {resumeTarget && (
        <section className="p-4 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <PlayCircle className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--accent)]">
                Continue where you left off
              </div>
              <p className="text-sm font-semibold text-[var(--text)] truncate">{resumeTarget.title}</p>
              <p className="text-xs text-[var(--text-secondary)] truncate">{resumeTarget.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button size="sm" variant="primary" onClick={resumeTarget.onResume}>
              {resumeTarget.actionLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => updatePreferences({ dismissedResumeId: resumeTarget.id })}
              aria-label="Dismiss continue card"
              title="Dismiss"
              className="h-8 w-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Modpacks Requiring Attention */}
      {attentionPacks.length > 0 && (
        <section className="p-4 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text)]">
                {attentionPacks.length} modpack(s) need validation or conflict review
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {attentionPacks.map((p) => p.name).join(', ')}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              selectPack(attentionPacks[0].id);
              setRoute('modpacks');
            }}
          >
            Inspect pack
          </Button>
        </section>
      )}

      {/* Your Modpacks & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 min-w-0">
          <SectionHeader
            title="Your modpacks"
            subtitle="Stored locally in IndexedDB — no account required."
            action={
              <Button size="sm" variant="secondary" onClick={() => setCreatePackOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                Create pack
              </Button>
            }
          />
          {modpacks.length === 0 ? (
            <div className="flex flex-col sm:flex-row items-center gap-5 p-6 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/60">
              {preferences.mascotEnabled && (
                <div className="shrink-0">
                  <OgMascot expression="waving" variant="bust" size={88} interactive showSparkles={false} />
                </div>
              )}
              <div className="text-center sm:text-left min-w-0 flex-1">
                <h3 className="text-base font-semibold text-[var(--text)]">No modpacks yet</h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-md">
                  Start from a blank modpack, generate one with AI Builder, or browse live Modrinth and CurseForge projects.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <Button variant="primary" size="sm" onClick={() => setCreatePackOpen(true)}>
                    <Plus className="w-3.5 h-3.5" />
                    Create manual pack
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setRoute('ai-builder')}>
                    <Sparkles className="w-3.5 h-3.5" />
                    Try AI Builder
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {modpacks.slice(0, 4).map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    selectPack(pack.id);
                    setRoute('modpacks');
                  }}
                  className="modx-card-hover text-left p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text)] truncate">{pack.name}</h3>
                    <CompatibilityText status={pack.validationStatus ?? 'unresolved'} compact />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-1">
                    {pack.description || `${pack.loader} pack for Minecraft ${pack.minecraftVersion}`}
                  </p>
                  <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                    <span className="truncate">
                      {pack.minecraftVersion} · {pack.loader} · {pack.mods.length} mods
                    </span>
                    <span className="shrink-0 ml-2">{formatRelativeDate(pack.updatedAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Adaptive Journey Progress (only shown when real progress exists) */}
          {selectedPack && activeObjectivesDone > 0 && (
            <div className="mt-4 p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span>
                  Journey progress for <strong className="text-[var(--text)]">{selectedPack.name}</strong>:{' '}
                  <span className="tabular-nums font-medium text-[var(--text)]">{activeObjectivesDone}</span> objective(s) completed
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRoute('guide')}
                className="text-[var(--accent)] font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Continue guide <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>

        <section className="min-w-0">
          <SectionHeader title="Recent activity" subtitle="Real local workspace events" />
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)]">
            {recentActivity.length === 0 ? (
              <div className="p-5 text-xs text-[var(--text-muted)] leading-relaxed">
                Actions such as creating packs, resolving dependencies, or exporting archives appear here.
              </div>
            ) : (
              recentActivity.slice(0, 6).map((act) => (
                <div key={act.id} className="p-3">
                  <div className="text-xs font-medium text-[var(--text)] truncate">{act.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate">{act.detail}</span>
                    <span className="shrink-0 tabular-nums">{formatRelativeDate(act.timestamp)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
          {downloadHistory.length > 0 && (
            <div className="mt-3 text-xs text-[var(--text-muted)] flex items-center justify-between gap-2 px-1">
              <span className="truncate">
                Latest export: {downloadHistory[0].fileName} ({formatBytes(downloadHistory[0].sizeBytes)})
              </span>
              <button
                type="button"
                onClick={() => setRoute('downloads')}
                className="text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
              >
                History
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Adaptive Recently Viewed (shown ONLY when user has real viewed projects) */}
      {recentVisited.length > 0 && (
        <section>
          <SectionHeader
            title="Recently viewed"
            subtitle="Jump back into projects you inspected."
            action={
              <button
                type="button"
                onClick={() => setRoute('my-mods')}
                className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                My Mods <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentVisited.slice(0, 4).map((item) => (
              <button
                key={item.projectId}
                type="button"
                onClick={() => openProjectDetail(item.projectId)}
                className="modx-card-hover flex items-center gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-left cursor-pointer"
              >
                <ModIcon src={item.iconUrl} alt={item.title} size="sm" className="modx-artwork" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[var(--text)] truncate">{item.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {formatRelativeDate(item.visitedAt)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Popular Mods from Mixed Providers */}
      <section>
        <SectionHeader
          title="Popular mods"
          subtitle={
            providerMeta?.curseforge?.configured
              ? 'Mixed live results from Modrinth and CurseForge sorted by downloads.'
              : 'Live catalog results sorted by downloads. (CurseForge requires CURSEFORGE_API_KEY on the server.)'
          }
          action={
            <button
              type="button"
              onClick={() => setRoute('explore')}
              className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Browse all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
        />
        {error && <ErrorBanner message={error} onRetry={loadFeed} className="mb-4" />}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
            : popular.map((proj) => <ModCard key={proj.id} project={proj} viewMode="grid" />)}
        </div>
      </section>

      {/* Recently Updated & Favorites */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section>
          <SectionHeader
            title="Recently updated"
            subtitle={
              providerMeta?.curseforge?.configured
                ? 'Fresh releases from Modrinth and CurseForge'
                : 'Fresh releases from Modrinth (CurseForge unconfigured)'
            }
          />
          <div className="space-y-2.5">
            {loading
              ? Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
              : recentUpdated.map((proj) => <ModCard key={proj.id} project={proj} viewMode="list" />)}
          </div>
        </section>

        <section>
          <SectionHeader
            title="Saved favorites"
            subtitle={favorites.length > 0 ? `${favorites.length} bookmarked project(s)` : 'Bookmark mods while browsing'}
          />
          {favProjects.length === 0 ? (
            <EmptyState
              icon={<Heart className="w-5 h-5" />}
              title="No saved favorites"
              description="Click the heart icon on any project in Explore to keep it handy here."
              action={
                <Button size="sm" variant="secondary" onClick={() => setRoute('explore')}>
                  Explore catalog
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {favProjects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => openProjectDetail(proj.id)}
                  className="modx-list-hover w-full text-left flex items-center justify-between gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ModIcon src={proj.icon_url} alt={proj.title} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text)] truncate">{proj.title}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate">{proj.author}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
