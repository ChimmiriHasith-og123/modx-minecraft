import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  LayoutGrid,
  Grid3X3,
  List,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  X,
  Scale,
  AlertTriangle,
  Ghost,
  Loader2,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  prefetchUnifiedPage,
  searchUnifiedProgressive,
  type UnifiedSearchResponse,
} from '../lib/modrinthClient.ts';
import type { ModProjectSummary, ProjectType } from '../../packages/core/schemas.ts';
import { EXPLORE_CATEGORIES } from '../lib/format.ts';
import { ModCard } from '../components/ModCard.tsx';
import { VersionSelect } from '../components/VersionSelect.tsx';
import { Button, EmptyState, ErrorBanner, SkeletonCard } from '../components/UI.tsx';

const EXPLORE_STATE_KEY = 'modx.explore.state.v1';

interface SavedExploreState {
  provider: 'all' | 'modrinth' | 'curseforge';
  projectType: ProjectType | 'all';
  loader: string;
  mcVersion: string;
  category: string;
  sortBy: 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated';
  clientSide: string;
  serverSide: string;
  page: number;
  matchSelectedPack: boolean;
  scrollY: number;
}

function loadExploreState(): Partial<SavedExploreState> {
  try {
    const raw = sessionStorage.getItem(EXPLORE_STATE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<SavedExploreState>;
  } catch {
    return {};
  }
}

export const ExplorePage: React.FC = () => {
  const {
    globalSearch,
    setGlobalSearch,
    preferences,
    updatePreferences,
    selectedPack,
    recentSearches,
    savedSearches,
    addRecentSearch,
    addSavedSearch,
    removeSavedSearch,
    compareProjectIds,
    setRoute,
  } = useWorkspace();

  const initialRef = useRef<Partial<SavedExploreState> | null>(null);
  if (initialRef.current === null) {
    initialRef.current = loadExploreState();
  }
  const init = initialRef.current;

  const [query, setQuery] = useState(globalSearch);
  const [debouncedQuery, setDebouncedQuery] = useState(globalSearch);
  const [provider, setProvider] = useState<'all' | 'modrinth' | 'curseforge'>(init.provider ?? 'all');
  const [projectType, setProjectType] = useState<ProjectType | 'all'>(init.projectType ?? 'mod');
  const [loader, setLoader] = useState<string>(init.loader ?? 'all');
  const [mcVersion, setMcVersion] = useState<string>(init.mcVersion ?? 'all');
  const [category, setCategory] = useState<string>(init.category ?? 'all');
  const [sortBy, setSortBy] = useState<'relevance' | 'downloads' | 'follows' | 'newest' | 'updated'>(
    init.sortBy ?? 'downloads'
  );
  const [clientSide, setClientSide] = useState<string>(init.clientSide ?? 'all');
  const [serverSide, setServerSide] = useState<string>(init.serverSide ?? 'all');
  const [page, setPage] = useState(init.page ?? 0);
  const [matchSelectedPack, setMatchSelectedPack] = useState(init.matchSelectedPack ?? false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [results, setResults] = useState<ModProjectSummary[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [providerMeta, setProviderMeta] = useState<UnifiedSearchResponse['providers']>();
  const [providerErrors, setProviderErrors] = useState<Record<string, string>>({});
  const [pendingProviders, setPendingProviders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 24;
  const didMountQueryRef = useRef(false);
  const scrollRestoredRef = useRef(false);

  // Persist filters across route changes inside the current tab
  useEffect(() => {
    try {
      const payload: SavedExploreState = {
        provider,
        projectType,
        loader,
        mcVersion,
        category,
        sortBy,
        clientSide,
        serverSide,
        page,
        matchSelectedPack,
        scrollY: window.scrollY || 0,
      };
      sessionStorage.setItem(EXPLORE_STATE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage limits
    }
  }, [provider, projectType, loader, mcVersion, category, sortBy, clientSide, serverSide, page, matchSelectedPack]);

  // Save scroll position smoothly on scroll
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        try {
          const prev = loadExploreState();
          sessionStorage.setItem(
            EXPLORE_STATE_KEY,
            JSON.stringify({ ...prev, scrollY: window.scrollY || 0 })
          );
        } catch {
          // ignore
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    setQuery(globalSearch);
  }, [globalSearch]);

  useEffect(() => {
    if (!didMountQueryRef.current) {
      didMountQueryRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
      setGlobalSearch(query);
      setPage(0);
      if (query.trim().length >= 2) addRecentSearch(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const effectiveLoader = matchSelectedPack && selectedPack ? selectedPack.loader : loader;
  const effectiveMcVersion =
    matchSelectedPack && selectedPack ? selectedPack.minecraftVersion : mcVersion;

  const fetchResults = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setProviderErrors({});
      setPendingProviders(provider === 'all' ? ['modrinth', 'curseforge'] : [provider]);
      searchUnifiedProgressive(
        {
          query: debouncedQuery,
          limit: pageSize,
          offset: page * pageSize,
          index: sortBy,
          provider,
          projectType,
          loader: effectiveLoader,
          mcVersion: effectiveMcVersion,
          category,
          clientSide,
          serverSide,
          signal,
        },
        (partial, remaining) => {
          setResults(partial.hits);
          setTotalHits(partial.total_hits);
          setProviderMeta(partial.providers);
          setProviderErrors(partial.errors ?? {});
          setPendingProviders(remaining);
          setLoading(false);
        }
      )
        .then((res) => {
          setResults(res.hits);
          setTotalHits(res.total_hits);
          setProviderMeta(res.providers);
          setProviderErrors(res.errors ?? {});
          setPendingProviders([]);

          // Restore scroll position once after returning from another page
          if (!scrollRestoredRef.current && init.scrollY && init.scrollY > 0) {
            scrollRestoredRef.current = true;
            window.requestAnimationFrame(() => {
              window.scrollTo({ top: init.scrollY!, behavior: 'auto' });
            });
          }

          // Idle prefetch of the next page for instant pagination
          const totalPages = Math.max(1, Math.ceil(res.total_hits / pageSize));
          if (page + 1 < totalPages) {
            const doPrefetch = () =>
              prefetchUnifiedPage({
                query: debouncedQuery,
                limit: pageSize,
                offset: (page + 1) * pageSize,
                index: sortBy,
                provider,
                projectType,
                loader: effectiveLoader,
                mcVersion: effectiveMcVersion,
                category,
                clientSide,
                serverSide,
              });
            const win = window as Window & {
              requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
            };
            if (typeof win.requestIdleCallback === 'function') {
              win.requestIdleCallback(doPrefetch, { timeout: 1200 });
            } else {
              window.setTimeout(doPrefetch, 400);
            }
          }
        })
        .catch((err) => {
          if (err instanceof Error && err.name === 'AbortError') return;
          setError(err instanceof Error ? err.message : 'Unable to search catalog.');
          setPendingProviders([]);
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [debouncedQuery, page, sortBy, provider, projectType, effectiveLoader, effectiveMcVersion, category, clientSide, serverSide]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchResults(controller.signal);
    return () => controller.abort();
  }, [fetchResults]);

  const totalPages = Math.max(1, Math.ceil(totalHits / pageSize));

  const resetFilters = () => {
    setQuery('');
    setProvider('all');
    setProjectType('mod');
    setLoader('all');
    setMcVersion('all');
    setCategory('all');
    setClientSide('all');
    setServerSide('all');
    setMatchSelectedPack(false);
    setSortBy('downloads');
    setPage(0);
  };

  const activeChips: Array<{ label: string; onRemove: () => void }> = [];
  if (provider !== 'all') activeChips.push({ label: `Source: ${provider}`, onRemove: () => setProvider('all') });
  if (projectType !== 'mod') activeChips.push({ label: `Type: ${projectType}`, onRemove: () => setProjectType('mod') });
  if (effectiveLoader !== 'all' && !matchSelectedPack)
    activeChips.push({ label: `Loader: ${effectiveLoader}`, onRemove: () => setLoader('all') });
  if (effectiveMcVersion !== 'all' && !matchSelectedPack)
    activeChips.push({ label: `MC: ${effectiveMcVersion}`, onRemove: () => setMcVersion('all') });
  if (category !== 'all') activeChips.push({ label: `Category: ${category}`, onRemove: () => setCategory('all') });
  if (clientSide !== 'all') activeChips.push({ label: `Client: ${clientSide}`, onRemove: () => setClientSide('all') });
  if (serverSide !== 'all') activeChips.push({ label: `Server: ${serverSide}`, onRemove: () => setServerSide('all') });

  const cfNotConfigured =
    providerMeta?.curseforge && !providerMeta.curseforge.configured;
  const showHerobrine = debouncedQuery.trim().toLowerCase() === 'herobrine';

  const FiltersPanel = (
    <div className="space-y-4">
      {selectedPack && (
        <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] cursor-pointer text-xs">
          <input
            type="checkbox"
            checked={matchSelectedPack}
            onChange={(e) => {
              setMatchSelectedPack(e.target.checked);
              setPage(0);
            }}
            className="mt-0.5 accent-[var(--accent)]"
          />
          <span>
            <span className="font-medium text-[var(--text)] block">Match active pack</span>
            <span className="text-[var(--text-muted)]">
              {selectedPack.minecraftVersion} · {selectedPack.loader}
            </span>
          </span>
        </label>
      )}

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Provider
        </label>
        <select
          value={provider}
          onChange={(e) => {
            setProvider(e.target.value as 'all' | 'modrinth' | 'curseforge');
            setPage(0);
          }}
          className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
        >
          <option value="all">All providers</option>
          <option value="modrinth">Modrinth</option>
          <option value="curseforge">CurseForge</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Content type
        </label>
        <select
          value={projectType}
          onChange={(e) => {
            setProjectType(e.target.value as ProjectType | 'all');
            setPage(0);
          }}
          className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
        >
          <option value="all">All content</option>
          <option value="mod">Mods</option>
          <option value="modpack">Modpacks</option>
          <option value="resourcepack">Resource packs</option>
          <option value="shader">Shaders</option>
          <option value="datapack">Data packs</option>
          <option value="plugin">Plugins</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Loader
        </label>
        <select
          value={effectiveLoader}
          disabled={matchSelectedPack && Boolean(selectedPack)}
          onChange={(e) => {
            setLoader(e.target.value);
            setPage(0);
          }}
          className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)] disabled:opacity-60"
        >
          <option value="all">All loaders</option>
          <option value="fabric">Fabric</option>
          <option value="neoforge">NeoForge</option>
          <option value="forge">Forge</option>
          <option value="quilt">Quilt</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Minecraft version
        </label>
        <VersionSelect
          value={effectiveMcVersion}
          disabled={matchSelectedPack && Boolean(selectedPack)}
          includeAllOption
          allLabel="All versions"
          onChange={(v) => {
            setMcVersion(v);
            setPage(0);
          }}
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          Category
        </label>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(0);
          }}
          className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
        >
          {EXPLORE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Client</label>
          <select
            value={clientSide}
            onChange={(e) => {
              setClientSide(e.target.value);
              setPage(0);
            }}
            className="w-full h-8 px-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="all">Any</option>
            <option value="required">Required</option>
            <option value="optional">Optional</option>
            <option value="unsupported">Unsupported</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Server</label>
          <select
            value={serverSide}
            onChange={(e) => {
              setServerSide(e.target.value);
              setPage(0);
            }}
            className="w-full h-8 px-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="all">Any</option>
            <option value="required">Required</option>
            <option value="optional">Optional</option>
            <option value="unsupported">Unsupported</option>
          </select>
        </div>
      </div>

      <Button variant="ghost" size="sm" className="w-full" onClick={resetFilters}>
        Reset filters
      </Button>

      {savedSearches.length > 0 && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
          <div className="text-xs font-medium text-[var(--text-muted)]">Saved searches</div>
          {savedSearches.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setQuery(s.query);
                  if (s.loader) setLoader(s.loader);
                  if (s.mcVersion) setMcVersion(s.mcVersion);
                  if (s.category) setCategory(s.category);
                  setPage(0);
                }}
                className="text-[var(--text-secondary)] hover:text-[var(--accent)] truncate cursor-pointer"
              >
                {s.label}
              </button>
              <button
                type="button"
                onClick={() => removeSavedSearch(s.id)}
                className="text-[var(--text-muted)] hover:text-[var(--error)] p-0.5 cursor-pointer"
                aria-label="Delete saved search"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Explore</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Unified catalog · {totalHits.toLocaleString()} matching projects
            {providerMeta?.curseforge?.configured
              ? ' (Modrinth + CurseForge)'
              : ' (Modrinth live · CurseForge server key not configured)'}
          </p>
        </div>
        {compareProjectIds.length > 0 && (
          <Button size="sm" variant="secondary" onClick={() => setRoute('compare')}>
            <Scale className="w-3.5 h-3.5" />
            Compare ({compareProjectIds.length}/2)
          </Button>
        )}
      </div>

      {/* Honest CurseForge setup notice when selected explicitly */}
      {provider === 'curseforge' && cfNotConfigured && (
        <div className="p-3.5 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] text-xs text-[var(--text-secondary)] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
          <span>
            Live CurseForge search requires a server-side <code className="font-mono text-[var(--text)]">CURSEFORGE_API_KEY</code> environment variable. It is not configured on this server. Switch back to <strong>All providers</strong> or <strong>Modrinth</strong> to browse live projects.
          </span>
        </div>
      )}

      {/* Independent partial provider error banner */}
      {Object.keys(providerErrors).length > 0 && provider === 'all' && (
        <div className="p-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] text-xs text-[var(--text-secondary)]">
          Partial provider issue:{' '}
          {Object.entries(providerErrors)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ')}
        </div>
      )}

      {showHerobrine && (
        <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--elevated)]/60 text-xs text-[var(--text-secondary)] flex items-center gap-2">
          <Ghost className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span>
            <strong className="text-[var(--text)]">Removed Herobrine.</strong> Showing real catalog matches below.
          </span>
        </div>
      )}

      {/* Search & Controls Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by mod name, keyword, or slug (e.g. sodium, create)..."
            className="w-full h-9 pl-9 pr-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value as typeof sortBy);
            setPage(0);
          }}
          aria-label="Sort results"
          className="h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
        >
          <option value="downloads">Most downloads</option>
          <option value="relevance">Relevance</option>
          <option value="follows">Most followed</option>
          <option value="updated">Recently updated</option>
          <option value="newest">Newest</option>
        </select>

        <Button
          size="sm"
          variant="secondary"
          className="h-9"
          onClick={() =>
            addSavedSearch({
              label: query.trim() || `${effectiveLoader} ${projectType}`,
              query: query.trim(),
              loader: effectiveLoader,
              mcVersion: effectiveMcVersion,
              category,
              projectType,
            })
          }
          title="Save this search"
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Save</span>
        </Button>

        <div className="hidden sm:flex items-center p-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)]">
          {(
            [
              { id: 'grid', icon: LayoutGrid, label: 'Detailed grid' },
              { id: 'compact', icon: Grid3X3, label: 'Compact grid' },
              { id: 'list', icon: List, label: 'List view' },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = preferences.catalogView === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => updatePreferences({ catalogView: mode.id })}
                title={mode.label}
                aria-label={mode.label}
                className={`h-7 w-7 flex items-center justify-center rounded cursor-pointer ${
                  active
                    ? 'bg-[var(--elevated)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>

        <Button
          size="sm"
          variant="secondary"
          className="lg:hidden h-9"
          onClick={() => setMobileFiltersOpen(true)}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters
        </Button>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
            >
              {chip.label}
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      {/* Recent Searches */}
      {recentSearches.length > 0 && !query && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
          <span>Recent:</span>
          {recentSearches.slice(0, 6).map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="hover:text-[var(--accent)] underline decoration-[var(--border)] underline-offset-2 cursor-pointer"
            >
              {term}
            </button>
          ))}
        </div>
      )}

      {/* Body Grid */}
      <div className="flex gap-6 items-start">
        <aside className="hidden lg:block w-56 shrink-0 sticky top-20">{FiltersPanel}</aside>

        <div className="flex-1 min-w-0">
          {error && <ErrorBanner message={error} onRetry={() => fetchResults()} className="mb-4" />}

          {pendingProviders.length > 0 && results.length > 0 && (
            <div className="mb-3 flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              <span>
                {loading
                  ? 'Updating results…'
                  : `Showing available matches · syncing ${pendingProviders.join(', ')}…`}
              </span>
            </div>
          )}

          {!loading && !error && results.length === 0 ? (
            <EmptyState
              icon={<Search className="w-5 h-5" />}
              title="No matching projects found"
              description="Try broadening your Minecraft version, loader, provider, or search terms."
              action={
                <Button size="sm" variant="secondary" onClick={resetFilters}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div
              className={`${
                preferences.catalogView === 'list'
                  ? 'space-y-2.5'
                  : preferences.catalogView === 'compact'
                  ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3'
                  : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4'
              } transition-opacity duration-150 ${loading && results.length > 0 ? 'opacity-65' : 'opacity-100'}`}
            >
              {loading && results.length === 0
                ? Array.from({ length: 9 }).map((_, i) => <SkeletonCard key={i} />)
                : results.map((proj) => (
                    <ModCard key={proj.id} project={proj} viewMode={preferences.catalogView} />
                  ))}
            </div>
          )}

          {/* Pagination */}
          {totalHits > pageSize && (
            <div className="mt-6 flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums">
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page === 0 || loading}
                  onClick={() => {
                    setPage((p) => Math.max(0, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => {
                    setPage((p) => p + 1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 flex justify-end"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="w-full max-w-xs h-full bg-[var(--bg)] border-l border-[var(--border)] p-4 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-semibold text-[var(--text)]">Filters</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1 text-[var(--text-muted)]"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {FiltersPanel}
          </div>
        </div>
      )}
    </div>
  );
};
