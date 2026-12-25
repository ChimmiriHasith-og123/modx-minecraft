import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  Plus,
  Check,
  Scale,
  Layers,
  Download,
  Eye,
  MoreHorizontal,
  ExternalLink,
  Link2,
  ShieldCheck,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import type { ModProjectSummary } from '../../packages/core/schemas.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatDownloads, formatRelativeDate } from '../lib/format.ts';
import { playSound } from '../lib/sound.ts';
import { Button, ModIcon } from './UI.tsx';
import { Tooltip } from './Tooltip.tsx';

interface ModCardProps {
  project: ModProjectSummary;
  viewMode: 'grid' | 'compact' | 'list';
}

export const ModCard: React.FC<ModCardProps> = ({ project, viewMode }) => {
  const {
    openProjectDetail,
    openAddDrawer,
    favorites,
    toggleFavorite,
    selectedPack,
    compareProjectIds,
    toggleCompareProject,
    preferences,
    pushToast,
  } = useWorkspace();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSide, setPreviewSide] = useState<'right' | 'left'>('right');
  const [menuOpen, setMenuOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isFav = favorites.includes(project.id);
  const isComparing = compareProjectIds.includes(project.id);
  const inPack = Boolean(selectedPack?.mods.some((m) => m.projectId === project.id));
  const altCount = project.alternateProviders?.length ?? 0;

  const providerLabel =
    project.provider === 'curseforge' ? 'CurseForge' : project.provider === 'modrinth' ? 'Modrinth' : project.provider;

  const isAsset = project.project_type === 'resourcepack' || project.project_type === 'shader';
  const packCompat = selectedPack
    ? (() => {
        const loaderMatch =
          isAsset ||
          !project.loaders?.length ||
          project.loaders.map((l) => l.toLowerCase()).includes(selectedPack.loader.toLowerCase());
        const verMatch =
          !project.versions?.length || project.versions.includes(selectedPack.minecraftVersion);
        if (loaderMatch && verMatch) return 'compatible';
        return 'check';
      })()
    : 'none';

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  const canHoverPreview = () => {
    if (!preferences.hoverPreviewsEnabled) return false;
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(pointer: coarse)').matches) return false;
    if (window.innerWidth < 1024) return false;
    return true;
  };

  const handleMouseEnter = () => {
    playSound('hover');
    if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
    if (!canHoverPreview()) return;
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      const rect = cardRef.current?.getBoundingClientRect();
      if (rect && rect.right + 300 > window.innerWidth) {
        setPreviewSide('left');
      } else {
        setPreviewSide('right');
      }
      setPreviewOpen(true);
    }, 390);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    leaveTimerRef.current = window.setTimeout(() => {
      setPreviewOpen(false);
    }, 110);
  };

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPreviewOpen(false);
    openAddDrawer(project);
  };

  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    const url = project.externalUrl ?? `https://modrinth.com/${project.project_type}/${project.slug}`;
    navigator.clipboard?.writeText(url).then(
      () => pushToast('Link copied', 'success', project.title),
      () => pushToast('Unable to copy link', 'warning')
    );
    setMenuOpen(false);
  };

  const moreMenu = (
    <div className="relative" ref={menuRef}>
      <Tooltip label="More options">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          aria-label={`More options for ${project.title}`}
          aria-expanded={menuOpen}
          className="h-8 w-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] transition-colors cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </Tooltip>
      {menuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 bottom-full mb-1.5 z-40 w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl animate-[modx-fade-in_120ms_ease-out]"
        >
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              openProjectDetail(project.id);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--elevated)] rounded-md cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            Quick preview
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--elevated)] rounded-md cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            Copy provider link
          </button>
          {project.externalUrl && (
            <a
              href={project.externalUrl}
              target="_blank"
              rel="noreferrer noopener"
              onClick={() => setMenuOpen(false)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--elevated)] rounded-md"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Open on {providerLabel}
            </a>
          )}
        </div>
      )}
    </div>
  );

  const hoverPreviewPopover = previewOpen && (
    <div
      onMouseEnter={() => {
        if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
      }}
      onMouseLeave={handleMouseLeave}
      onClick={(e) => e.stopPropagation()}
      className={`hidden lg:block absolute top-0 ${
        previewSide === 'right' ? 'left-full ml-3' : 'right-full mr-3'
      } z-[var(--z-popover)] w-72 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl animate-[modx-fade-in_130ms_ease-out]`}
      role="region"
      aria-label={`Quick preview of ${project.title}`}
    >
      <div className="flex items-start gap-3">
        <ModIcon src={project.icon_url} alt={project.title} size="md" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[var(--text)] truncate">{project.title}</div>
          <div className="text-[11px] text-[var(--text-muted)] truncate">
            {project.author} · {providerLabel}
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-4">
        {project.description || 'No description provided.'}
      </p>

      <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <Download className="w-3 h-3" />
            Downloads
          </span>
          <span className="font-medium text-[var(--text)]" title={`${project.downloads.toLocaleString()} downloads`}>
            {formatDownloads(project.downloads)}
          </span>
        </div>
        {(project.loaders?.length ?? 0) > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Loaders</span>
            <span className="text-[var(--text)] truncate max-w-[160px]">
              {project.loaders!.slice(0, 4).join(', ')}
            </span>
          </div>
        )}
        {(project.versions?.length ?? 0) > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Minecraft</span>
            <span className="text-[var(--text)] truncate max-w-[160px]">
              {project.versions!.slice(-3).reverse().join(', ')}
            </span>
          </div>
        )}
        {selectedPack && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[var(--text-muted)]">Active pack</span>
            {packCompat === 'compatible' ? (
              <span className="inline-flex items-center gap-1 text-[var(--accent)] font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                Likely match
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[var(--warning)] font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                Check versions
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Button size="sm" variant="primary" className="flex-1" onClick={handleAdd}>
          {inPack ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {inPack ? 'Manage' : 'Add to pack'}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setPreviewOpen(false);
            openProjectDetail(project.id);
          }}
        >
          Details
        </Button>
      </div>
    </div>
  );

  if (viewMode === 'list') {
    return (
      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={() => openProjectDetail(project.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openProjectDetail(project.id);
          }
        }}
        className="group modx-list-hover flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] cursor-pointer"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="overflow-hidden rounded-md shrink-0">
            <ModIcon src={project.icon_url} alt={project.title} size="md" className="modx-artwork" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
              <h3 className="text-sm font-semibold text-[var(--text)] truncate group-hover:text-[var(--accent)] transition-colors">
                {project.title}
              </h3>
              <span className="text-xs text-[var(--text-muted)] shrink-0">by {project.author}</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{project.description}</p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
              <span className={project.provider === 'curseforge' ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-[var(--accent)] font-medium'}>
                {providerLabel}
              </span>
              {altCount > 0 && (
                <>
                  <span aria-hidden="true">/</span>
                  <Tooltip label="Verified match also available on another provider">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3 h-3" />+{altCount} source
                    </span>
                  </Tooltip>
                </>
              )}
              <span aria-hidden="true">·</span>
              <Tooltip label={`${project.downloads.toLocaleString()} total downloads`}>
                <span className="inline-flex items-center gap-1">
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>{formatDownloads(project.downloads)}</span>
                </span>
              </Tooltip>
              {(project.loaders?.length ?? 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{project.loaders!.slice(0, 3).join(', ')}</span>
                </>
              )}
              {project.date_modified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {formatRelativeDate(project.date_modified)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 justify-end">
          <Tooltip label="Quick preview">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openProjectDetail(project.id);
              }}
              aria-label={`Quick preview ${project.title}`}
              className="h-8 w-8 hidden sm:flex items-center justify-center rounded-md text-[var(--text-muted)] opacity-70 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-[var(--text)] hover:bg-[var(--elevated)] transition-all cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
          <Tooltip label={isComparing ? 'Remove from compare' : 'Compare'}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCompareProject(project.id);
              }}
              aria-label={isComparing ? 'Remove from comparison' : 'Add to comparison'}
              className={`h-8 w-8 flex items-center justify-center rounded-md border transition-colors cursor-pointer ${
                isComparing
                  ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
          <Tooltip label={isFav ? 'Remove favorite' : 'Favorite'}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(project.id);
              }}
              aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
              className="h-8 w-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--error)] hover:bg-[var(--elevated)] transition-colors cursor-pointer"
            >
              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-[var(--error)] text-[var(--error)]' : ''}`} />
            </button>
          </Tooltip>
          {moreMenu}
          <Button size="sm" variant={inPack ? 'secondary' : 'primary'} onClick={handleAdd}>
            {inPack ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                Manage
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                Add
              </>
            )}
          </Button>
        </div>
        {hoverPreviewPopover}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={() => openProjectDetail(project.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openProjectDetail(project.id);
        }
      }}
      className="group modx-card-hover flex flex-col h-full p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] cursor-pointer"
    >
      <div className="flex items-start gap-3">
        <div className="overflow-hidden rounded-md shrink-0">
          <ModIcon
            src={project.icon_url}
            alt={project.title}
            size={viewMode === 'compact' ? 'sm' : 'md'}
            className="modx-artwork"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[var(--text)] truncate leading-snug group-hover:text-[var(--accent)] transition-colors">
            {project.title}
          </h3>
          <div className="text-xs text-[var(--text-muted)] truncate mt-0.5 flex items-center gap-1">
            <span className="truncate">{project.author}</span>
            <span aria-hidden="true">·</span>
            <span className={project.provider === 'curseforge' ? 'text-amber-600 dark:text-amber-400 shrink-0 font-medium' : 'text-[var(--accent)] shrink-0 font-medium'}>
              {providerLabel}
            </span>
          </div>
        </div>
        <Tooltip label={isFav ? 'Remove favorite' : 'Favorite'}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(project.id);
            }}
            aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
            className="p-1.5 -m-1 rounded-md text-[var(--text-muted)] hover:text-[var(--error)] hover:bg-[var(--elevated)] shrink-0 transition-colors cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-[var(--error)] text-[var(--error)]' : ''}`} />
          </button>
        </Tooltip>
      </div>

      <p
        className={`mt-2.5 text-xs text-[var(--text-secondary)] leading-relaxed flex-1 ${
          viewMode === 'compact' ? 'line-clamp-2' : 'line-clamp-3'
        }`}
      >
        {project.description}
      </p>

      <div className="mt-3 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
        <Tooltip label={`${project.downloads.toLocaleString()} total downloads`}>
          <span className="inline-flex items-center gap-1">
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>{formatDownloads(project.downloads)}</span>
          </span>
        </Tooltip>
        {(project.loaders?.length ?? 0) > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[130px]">{project.loaders!.slice(0, 3).join('/')}</span>
          </>
        )}
        {altCount > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <Tooltip label="Also verified on another provider">
              <span className="inline-flex items-center gap-0.5 text-[var(--text-secondary)]">
                <Layers className="w-3 h-3" />+{altCount}
              </span>
            </Tooltip>
          </>
        )}
        {project.date_modified && viewMode === 'grid' && (
          <>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(project.date_modified)}</span>
          </>
        )}
      </div>

      <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <Tooltip label={isComparing ? 'Remove from compare' : 'Compare'}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCompareProject(project.id);
              }}
              aria-label={isComparing ? 'Remove from comparison' : 'Add to comparison'}
              className={`h-8 px-2 text-xs inline-flex items-center gap-1 rounded-md transition-colors cursor-pointer ${
                isComparing
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isComparing ? 'Comparing' : 'Compare'}</span>
            </button>
          </Tooltip>
          <Tooltip label="Quick preview">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openProjectDetail(project.id);
              }}
              aria-label={`Quick preview ${project.title}`}
              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 hover:text-[var(--text)] hover:bg-[var(--elevated)] transition-all cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
          {moreMenu}
        </div>
        <Button size="sm" variant={inPack ? 'secondary' : 'primary'} onClick={handleAdd}>
          {inPack ? (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
              In pack
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              Add
            </>
          )}
        </Button>
      </div>
      {hoverPreviewPopover}
    </div>
  );
};
