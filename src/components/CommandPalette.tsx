import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Layers,
  BookOpen,
  Library,
  Sparkles,
  Stethoscope,
  Zap,
  RefreshCw,
  Scale,
  Download,
  Settings,
  Code2,
  Compass,
  LayoutDashboard,
  Plus,
  Heart,
  X,
  ArrowRight,
  Loader2,
  Ghost,
} from 'lucide-react';
import { useWorkspace, type NavRoute } from '../context/WorkspaceContext.tsx';
import { searchUnified } from '../lib/modrinthClient.ts';
import type { ModProjectSummary } from '../../packages/core/schemas.ts';
import { ModIcon } from './UI.tsx';
import { formatDownloads } from '../lib/format.ts';

interface PaletteItem {
  id: string;
  section: string;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

const ROUTE_ITEMS: Array<{ route: NavRoute; label: string; subtitle: string; icon: React.ReactNode }> = [
  { route: 'overview', label: 'Overview', subtitle: 'Workspace dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { route: 'explore', label: 'Explore Mods', subtitle: 'Unified Modrinth & CurseForge catalog', icon: <Compass className="w-4 h-4" /> },
  { route: 'ai-builder', label: 'AI Builder', subtitle: 'Build verified modpacks from prompts', icon: <Sparkles className="w-4 h-4" /> },
  { route: 'modpacks', label: 'Modpacks Studio', subtitle: 'Edit, resolve, graph & export packs', icon: <Layers className="w-4 h-4" /> },
  { route: 'guide', label: 'Guide & Journey', subtitle: 'Interactive progression & how-to-play', icon: <BookOpen className="w-4 h-4" /> },
  { route: 'my-mods', label: 'My Mods & Recall', subtitle: 'History, notes, favorites & collections', icon: <Library className="w-4 h-4" /> },
  { route: 'doctor', label: 'MODX Doctor', subtitle: 'Crash log diagnosis & repair preview', icon: <Stethoscope className="w-4 h-4" /> },
  { route: 'boost', label: 'MODX Boost', subtitle: 'Hardware RAM & JVM optimization', icon: <Zap className="w-4 h-4" /> },
  { route: 'sync', label: 'MODX Sync', subtitle: 'Cross-device multiplayer pack codes', icon: <RefreshCw className="w-4 h-4" /> },
  { route: 'compare', label: 'Compare', subtitle: 'Side-by-side mod comparison', icon: <Scale className="w-4 h-4" /> },
  { route: 'downloads', label: 'Downloads & Exports', subtitle: 'Export history & reports', icon: <Download className="w-4 h-4" /> },
  { route: 'settings', label: 'Settings', subtitle: 'Themes, sound, privacy & providers', icon: <Settings className="w-4 h-4" /> },
  { route: 'developer', label: 'Developer Center', subtitle: 'API endpoints, SDK & schemas', icon: <Code2 className="w-4 h-4" /> },
];

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setRoute,
    modpacks,
    selectPack,
    favorites,
    recall,
    setCreatePackOpen,
    openProjectDetail,
    openAddDrawer,
    setOnboardingOpen,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [liveResults, setLiveResults] = useState<ModProjectSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const close = () => {
    setCommandPaletteOpen(false);
    setQuery('');
    setLiveResults([]);
    setActiveIndex(0);
  };

  useEffect(() => {
    if (!commandPaletteOpen) return;
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [commandPaletteOpen]);

  // Debounced live unified search
  useEffect(() => {
    if (!commandPaletteOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setLiveResults([]);
      setSearching(false);
      return;
    }
    const ctrl = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchUnified({
          query: trimmed,
          limit: 6,
          provider: 'all',
          index: 'relevance',
          signal: ctrl.signal,
        });
        setLiveResults(res.hits);
      } catch {
        // Ignore aborted or failed search
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, commandPaletteOpen]);

  const showHerobrineEgg = query.trim().toLowerCase() === 'herobrine';

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    // Live provider results first when searching
    for (const proj of liveResults) {
      list.push({
        id: `mod-${proj.id}`,
        section: 'Catalog Results',
        label: proj.title,
        subtitle: `${proj.provider === 'curseforge' ? 'CurseForge' : 'Modrinth'} · ${proj.author} · ${formatDownloads(proj.downloads)} downloads`,
        icon: <ModIcon src={proj.icon_url} alt={proj.title} size="sm" />,
        onSelect: () => {
          close();
          openProjectDetail(proj.id);
        },
      });
    }

    // Matching local modpacks
    const matchedPacks = modpacks.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.loader.toLowerCase().includes(q) || p.minecraftVersion.includes(q)
    );
    for (const p of matchedPacks.slice(0, 4)) {
      list.push({
        id: `pack-${p.id}`,
        section: 'Modpacks',
        label: p.name,
        subtitle: `${p.minecraftVersion} · ${p.loader} · ${p.mods.length} mod(s)`,
        icon: <Layers className="w-4 h-4 text-[var(--accent)]" />,
        onSelect: () => {
          selectPack(p.id);
          setRoute('modpacks');
          close();
        },
      });
    }

    // Quick actions
    const actions: PaletteItem[] = [
      {
        id: 'act-new-pack',
        section: 'Quick Actions',
        label: 'Create new modpack',
        subtitle: 'Start a fresh pack in Studio',
        icon: <Plus className="w-4 h-4 text-[var(--accent)]" />,
        onSelect: () => {
          close();
          setCreatePackOpen(true);
        },
      },
      {
        id: 'act-tour',
        section: 'Quick Actions',
        label: 'Launch workspace tour',
        subtitle: 'Interactive quick walkthrough',
        icon: <Sparkles className="w-4 h-4" />,
        onSelect: () => {
          close();
          setOnboardingOpen(true);
        },
      },
    ];
    for (const a of actions) {
      if (!q || a.label.toLowerCase().includes(q) || (a.subtitle ?? '').toLowerCase().includes(q)) {
        list.push(a);
      }
    }

    // Saved / Favorites from Recall
    if (q) {
      for (const favId of favorites) {
        const rec = recall[favId];
        if (rec && rec.title.toLowerCase().includes(q)) {
          list.push({
            id: `fav-${favId}`,
            section: 'Favorites',
            label: rec.title,
            subtitle: `Saved mod · ${rec.provider}`,
            icon: <Heart className="w-4 h-4 text-[var(--error)]" />,
            onSelect: () => {
              close();
              openProjectDetail(favId);
            },
          });
        }
      }
    }

    // Navigation routes
    for (const r of ROUTE_ITEMS) {
      if (!q || r.label.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q)) {
        list.push({
          id: `nav-${r.route}`,
          section: 'Pages',
          label: r.label,
          subtitle: r.subtitle,
          icon: r.icon,
          onSelect: () => {
            setRoute(r.route);
            close();
          },
        });
      }
    }

    // Keep unused import check happy when adding quick-add button
    void openAddDrawer;

    return list;
  }, [query, liveResults, modpacks, favorites, recall, openProjectDetail, selectPack, setRoute, setCreatePackOpen, setOnboardingOpen, openAddDrawer]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, liveResults.length]);

  useEffect(() => {
    if (!commandPaletteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandPaletteOpen, items, activeIndex]);

  if (!commandPaletteOpen) return null;

  let lastSection = '';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 backdrop-blur-sm px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden animate-[modx-modal-in_150ms_ease-out]">
        <div className="flex items-center gap-3 px-4 h-13 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mods, modpacks, pages, or commands..."
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {searching && <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />}
          <button
            type="button"
            onClick={close}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {showHerobrineEgg && (
          <div className="px-4 py-2.5 bg-[var(--elevated)] border-b border-[var(--border-subtle)] flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <Ghost className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>
              <strong className="text-[var(--text)]">Removed Herobrine.</strong> (Or did we? No actual mod catalog results were harmed.)
            </span>
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto py-2">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              No matching commands or projects found.
            </div>
          ) : (
            items.map((item, idx) => {
              const showHeader = item.section !== lastSection;
              lastSection = item.section;
              const active = idx === activeIndex;
              return (
                <React.Fragment key={item.id}>
                  {showHeader && (
                    <div className="px-4 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {item.section}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`w-full px-4 py-2 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      active ? 'bg-[var(--elevated)] text-[var(--text)]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 bg-[var(--bg)]/60 border border-[var(--border-subtle)]">
                      {item.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[var(--text)] truncate">{item.label}</div>
                      {item.subtitle && (
                        <div className="text-[11px] text-[var(--text-muted)] truncate">{item.subtitle}</div>
                      )}
                    </div>
                    <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent)] opacity-100' : 'opacity-0'}`} />
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg)]/40 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <span className="font-mono">MODX Quick Jump</span>
        </div>
      </div>
    </div>
  );
};
