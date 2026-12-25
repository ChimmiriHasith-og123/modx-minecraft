import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, Search, Check, AlertCircle } from 'lucide-react';
import {
  filterDiscoveredVersions,
  type McVersionCatalog,
} from '../../packages/core/versions.ts';
import {
  fetchMinecraftVersionCatalog,
  getInitialVersionCatalog,
} from '../lib/versionsClient.ts';

interface VersionSelectProps {
  value: string;
  onChange: (version: string) => void;
  disabled?: boolean;
  includeAllOption?: boolean;
  allLabel?: string;
  includeAutoOption?: boolean;
  autoLabel?: string;
  className?: string;
  ariaLabel?: string;
}

export const VersionSelect: React.FC<VersionSelectProps> = ({
  value,
  onChange,
  disabled = false,
  includeAllOption = false,
  allLabel = 'All versions',
  includeAutoOption = false,
  autoLabel = 'Auto-select best stable',
  className = '',
  ariaLabel = 'Minecraft version',
}) => {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<McVersionCatalog>(() => getInitialVersionCatalog());
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showPreReleases, setShowPreReleases] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetchMinecraftVersionCatalog(false).then((next) => {
      if (active) setCatalog(next);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setLoading(true);
    try {
      const fresh = await fetchMinecraftVersionCatalog(true);
      setCatalog(fresh);
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(
    () =>
      filterDiscoveredVersions(catalog.versions, {
        query: search,
        includeSnapshots: showSnapshots,
        includePreReleases: showPreReleases,
        ensureVersion: value,
      }),
    [catalog.versions, search, showSnapshots, showPreReleases, value]
  );

  const displayLabel =
    value === 'all' && includeAllOption
      ? allLabel
      : value === 'auto' && includeAutoOption
      ? autoLabel
      : value;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)] flex items-center justify-between gap-2 disabled:opacity-60 hover:border-[var(--accent)]/60 transition-colors cursor-pointer"
      >
        <span className="truncate tabular-nums">{displayLabel}</span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[240px] rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-[var(--border-subtle)] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search version (e.g. 1.21.4, 1.12.2)..."
                className="w-full h-8 pl-8 pr-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPreReleases}
                    onChange={(e) => setShowPreReleases(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Pre/RC
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSnapshots}
                    onChange={(e) => setShowSnapshots(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Snapshots
                </label>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh version list from Mojang & Modrinth"
                className="inline-flex items-center gap-1 hover:text-[var(--accent)] cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            {catalog.staleFallback && (
              <div className="flex items-center gap-1.5 text-[10px] text-[var(--warning)]">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>Showing cached fallback (live version API unavailable)</span>
              </div>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {includeAllOption && (
              <button
                type="button"
                onClick={() => {
                  onChange('all');
                  setOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left text-xs hover:bg-[var(--elevated)] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="text-[var(--text)]">{allLabel}</span>
                {value === 'all' && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
              </button>
            )}
            {includeAutoOption && (
              <button
                type="button"
                onClick={() => {
                  onChange('auto');
                  setOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left text-xs hover:bg-[var(--elevated)] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="text-[var(--text)]">{autoLabel}</span>
                {value === 'auto' && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
              </button>
            )}
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-xs text-[var(--text-muted)] text-center">
                No matching versions found.
              </div>
            ) : (
              filtered.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onChange(v.id);
                    setOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs hover:bg-[var(--elevated)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[var(--text)] tabular-nums truncate">{v.id}</span>
                    {v.kind !== 'release' && (
                      <span className="text-[10px] text-[var(--warning)] uppercase">{v.kind}</span>
                    )}
                    {!v.modCatalogSupported && (
                      <span className="text-[10px] text-[var(--text-muted)]" title="Not listed in Modrinth mod catalog yet">
                        vanilla
                      </span>
                    )}
                  </div>
                  {value === v.id && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
