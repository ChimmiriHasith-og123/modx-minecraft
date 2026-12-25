import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Download,
  Upload,
  Trash2,
  Copy,
  Pin,
  PinOff,
  History,
  GitBranch,
  BookOpen,
  Package,
  Archive,
  RotateCcw,
  Search,
  AlertTriangle,
  CheckCircle2,
  FileJson,
  FileArchive,
  Globe,
  Server,
  Play,
  GitMerge,
  Sparkles,
  Heart,
  CloudOff,
  Check,
  Loader2,
  LayoutGrid,
  List,
  Wrench,
} from 'lucide-react';
import {
  buildPortableGuideBundle,
  buildVanillaDatapackFiles,
  exportCurseForgeCompatibleManifest,
  exportDatapackZipBlob,
  exportOfflineHtmlGuide,
  exportProgressionMarkdown,
  exportUniversalManifest,
  generateModxLockfile,
  inspectJarMetadata,
  inspectMrpackArchive,
  parseJsonManifestText,
  parsePlainTextModList,
  type ImportInspectionResult,
  type ResolutionResult,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatBytes, formatRelativeDate, formatShortDate, triggerBlobDownload } from '../lib/format.ts';
import { getProjectVersions, searchModrinth } from '../lib/modrinthClient.ts';
import { generatePresentationCardBlob } from '../lib/presentationCard.ts';
import { DependencyGraph } from '../components/DependencyGraph.tsx';
import { StudioAssetsPanel, StudioHostingPanel } from '../components/StudioContentPanel.tsx';
import { MergePackModal } from '../components/MergePackModal.tsx';
import { ManualInstallWizard } from '../components/ManualInstallWizard.tsx';
import { Button, CompatibilityText, ConfirmDialog, EmptyState, ModIcon } from '../components/UI.tsx';

type StudioTab = 'mods' | 'content' | 'hosting' | 'guide' | 'graph' | 'snapshots' | 'progression' | 'export';

export const StudioPage: React.FC = () => {
  const {
    modpacks,
    selectedPack,
    selectPack,
    setCreatePackOpen,
    openPlayExportModal,
    createModpack,
    updateModpack,
    replaceModpack,
    duplicateModpack,
    deleteModpack,
    restoreSnapshot,
    removeModFromPack,
    runPackResolution,
    exportPackMrpack,
    recordDownload,
    openProjectDetail,
    setRoute,
    pushToast,
    saveStatus,
    saveError,
    retrySave,
    openAiEditorForPack,
    exportWorkspaceJson,
    importWorkspaceBackupJson,
  } = useWorkspace();

  const [tab, setTab] = useState<StudioTab>('mods');
  const [simpleMode, setSimpleMode] = useState<boolean>(true);
  const [modFilter, setModFilter] = useState('');
  const [packSearch, setPackSearch] = useState('');
  const [packSort, setPackSort] = useState<'updated' | 'name' | 'mods'>('updated');
  const [packViewMode, setPackViewMode] = useState<'list' | 'grid'>('list');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [resolving, setResolving] = useState(false);
  const [lastResolution, setLastResolution] = useState<ResolutionResult | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [importPreview, setImportPreview] = useState<ImportInspectionResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [mergeSourcePackId, setMergeSourcePackId] = useState<string | null>(null);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [mergeIncomingMods, setMergeIncomingMods] = useState<import('../../packages/core/index.ts').PackModEntry[] | null>(null);
  const [mergeSourceLabel, setMergeSourceLabel] = useState('');
  const [sortCol, setSortCol] = useState<'title' | 'role' | 'size'>('title');
  const [sortAsc, setSortAsc] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const { completedObjectives } = useWorkspace();

  const visiblePacks = useMemo(() => {
    const q = packSearch.trim().toLowerCase();
    const list = modpacks.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (onlyFavorites && !p.favorite) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.minecraftVersion.toLowerCase().includes(q) && !p.loader.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (packSort === 'name') return a.name.localeCompare(b.name);
      if (packSort === 'mods') return b.mods.length - a.mods.length;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
  }, [modpacks, showArchived, onlyFavorites, packSearch, packSort]);

  const filteredMods = useMemo(() => {
    if (!selectedPack) return [];
    const q = modFilter.trim().toLowerCase();
    const list = !q
      ? [...selectedPack.mods]
      : selectedPack.mods.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.slug.toLowerCase().includes(q) ||
            m.author.toLowerCase().includes(q)
        );
    list.sort((a, b) => {
      const dir = sortAsc ? 1 : -1;
      if (sortCol === 'size') return (a.fileSize - b.fileSize) * dir;
      if (sortCol === 'role') return a.installedAs.localeCompare(b.installedAs) * dir;
      return a.title.localeCompare(b.title) * dir;
    });
    return list;
  }, [selectedPack, modFilter, sortCol, sortAsc]);

  const categoryBreakdown = useMemo(() => {
    if (!selectedPack) return [];
    const map = new Map<string, number>();
    for (const m of selectedPack.mods.filter((x) => x.enabled)) {
      for (const c of m.categories.slice(0, 2)) {
        map.set(c, (map.get(c) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [selectedPack]);

  const totalSize = useMemo(
    () => (selectedPack ? selectedPack.mods.filter((m) => m.enabled).reduce((s, m) => s + m.fileSize, 0) : 0),
    [selectedPack]
  );

  const handleResolve = async () => {
    if (!selectedPack) return;
    setResolving(true);
    try {
      const res = await runPackResolution(selectedPack.id);
      if (res) {
        setLastResolution(res);
        const errCount = res.conflicts.filter((c) => c.severity === 'error').length;
        pushToast(
          errCount === 0 ? 'Validation passed' : `Found ${errCount} conflict(s)`,
          errCount === 0 ? 'success' : 'warning',
          `Resolved ${res.addedDependencies.length} new dependency(ies).`
        );
      }
    } catch (err) {
      pushToast('Validation failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setResolving(false);
    }
  };

  const handleBulkToggle = (enabled: boolean) => {
    if (!selectedPack || selectedIds.length === 0) return;
    updateModpack(
      selectedPack.id,
      (pack) => ({
        ...pack,
        mods: pack.mods.map((m) => (selectedIds.includes(m.projectId) ? { ...m, enabled } : m)),
        validationStatus: 'unresolved',
      }),
      `Before bulk ${enabled ? 'enable' : 'disable'} (${selectedIds.length} mods)`
    );
    setSelectedIds([]);
  };

  const handleBulkRemove = () => {
    if (!selectedPack || selectedIds.length === 0) return;
    updateModpack(
      selectedPack.id,
      (pack) => ({
        ...pack,
        mods: pack.mods.filter((m) => !selectedIds.includes(m.projectId)),
        validationStatus: 'unresolved',
      }),
      `Before bulk remove (${selectedIds.length} mods)`
    );
    setSelectedIds([]);
    pushToast('Removed selected mods', 'info');
  };

  const handleImportFile = async (file: File) => {
    const ext = file.name.toLowerCase();
    try {
      let inspection: ImportInspectionResult;
      if (ext.endsWith('.mrpack') || ext.endsWith('.zip')) {
        inspection = await inspectMrpackArchive(await file.arrayBuffer());
      } else if (ext.endsWith('.jar')) {
        inspection = await inspectJarMetadata(await file.arrayBuffer());
      } else if (ext.endsWith('.json')) {
        inspection = parseJsonManifestText(await file.text());
      } else {
        inspection = parsePlainTextModList(await file.text());
      }
      setImportPreview(inspection);
    } catch (err) {
      pushToast('Import inspection failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      const targetMc = importPreview.minecraftVersionHint ?? '1.21.1';
      const targetLoader = importPreview.loaderHint ?? 'fabric';
      const packName = importPreview.packNameHint || 'Imported Modpack';

      const newPack = createModpack({
        name: packName,
        description: `Imported from ${importPreview.format} (${importPreview.items.length} item(s) detected).`,
        minecraftVersion: targetMc,
        loader: targetLoader,
      });

      const resolvedEntries: import('../../packages/core/index.ts').PackModEntry[] = [];
      let unmatched = 0;
      const pushUnmatchedLocal = (item: ImportInspectionResult['items'][number], idx: number) => {
        unmatched += 1;
        const safeSlug = (item.identifier || item.titleHint || `local-mod-${idx}`)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || `local-mod-${idx}`;
        resolvedEntries.push({
          projectId: `local:${safeSlug}`,
          slug: safeSlug,
          title: item.titleHint || item.identifier || `Unmatched mod ${idx + 1}`,
          author: 'Local / Unmatched import',
          iconUrl: null,
          projectType: 'mod',
          categories: [],
          provider: 'local',
          versionId: `local-${item.versionHint || 'unknown'}`,
          versionNumber: item.versionHint || 'unknown',
          versionType: 'release',
          fileName: `${safeSlug}.jar`,
          fileSize: 0,
          downloadUrl: '',
          hashes: {},
          clientSide: 'unknown',
          serverSide: 'unknown',
          enabled: true,
          pinned: true,
          installedAs: 'user',
          requiredBy: [],
          dependencies: [],
          compatibilityStatus: 'unresolved',
          gameVersions: [targetMc],
          loaders: [targetLoader],
        });
      };

      let idx = 0;
      for (const item of importPreview.items) {
        idx += 1;
        if (idx > 60) {
          pushUnmatchedLocal(item, idx);
          continue;
        }
        try {
          const search = await searchModrinth({
            query: item.projectId || item.titleHint,
            projectType: 'mod',
            loader: targetLoader,
            mcVersion: targetMc,
            limit: 2,
          });
          const match = search.hits[0];
          if (!match) {
            pushUnmatchedLocal(item, idx);
            continue;
          }
          const vers = await getProjectVersions(match.id, {
            loaders: [targetLoader],
            gameVersions: [targetMc],
          });
          const chosen = vers.find((v) => v.version_type === 'release') ?? vers[0];
          if (!chosen) {
            pushUnmatchedLocal(item, idx);
            continue;
          }
          const f = chosen.files.find((x) => x.primary) ?? chosen.files[0];
          resolvedEntries.push({
            projectId: match.id,
            slug: match.slug,
            title: match.title,
            author: match.author,
            iconUrl: match.icon_url,
            projectType: match.project_type,
            categories: match.categories,
            provider: 'modrinth' as const,
            versionId: chosen.id,
            versionNumber: chosen.version_number,
            versionType: chosen.version_type,
            fileName: f?.filename ?? `${match.slug}.jar`,
            fileSize: f?.size ?? 0,
            downloadUrl: f?.url ?? '',
            hashes: f?.hashes ?? {},
            clientSide: match.client_side,
            serverSide: match.server_side,
            enabled: true,
            pinned: false,
            installedAs: 'user' as const,
            requiredBy: [],
            dependencies: chosen.dependencies ?? [],
            compatibilityStatus: 'metadata-compatible' as const,
            gameVersions: chosen.game_versions,
            loaders: chosen.loaders,
          });
        } catch {
          pushUnmatchedLocal(item, idx);
        }
      }

      if (resolvedEntries.length > 0) {
        updateModpack(newPack.id, (p) => ({
          ...p,
          mods: resolvedEntries,
          validationStatus: unmatched > 0 ? 'unresolved' : 'metadata-compatible',
        }));
      }
      setImportPreview(null);
      pushToast(
        `Imported "${packName}"`,
        'success',
        `Matched ${resolvedEntries.length - unmatched} on Modrinth${unmatched ? ` · ${unmatched} preserved as local/unresolved` : ''}.`
      );
    } finally {
      setImporting(false);
    }
  };

  const downloadTextFile = (content: string, fileName: string, format: string, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    triggerBlobDownload(blob, fileName);
    if (selectedPack) {
      recordDownload({
        packId: selectedPack.id,
        packName: selectedPack.name,
        fileName,
        format,
        sizeBytes: blob.size,
        status: 'completed',
      });
    }
    pushToast(`Downloaded ${fileName}`, 'success');
  };

  // Placeholder memo kept empty; DependencyGraph computes interactive SVG layout directly

  const slugName = selectedPack
    ? selectedPack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack'
    : 'modpack';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">My Modpacks</h1>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border ${
                saveStatus === 'error'
                  ? 'border-[var(--error)]/40 bg-[var(--error-soft)] text-[var(--error)]'
                  : saveStatus === 'saving'
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                  : 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
              title={saveError ?? 'Autosaved locally in IndexedDB'}
            >
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Saving…
                </>
              ) : saveStatus === 'error' ? (
                <>
                  <CloudOff className="w-3 h-3" />
                  Save failed
                  <button
                    type="button"
                    onClick={retrySave}
                    className="underline ml-1 cursor-pointer"
                  >
                    Retry
                  </button>
                </>
              ) : (
                <>
                  <Check className="w-3 h-3" />
                  Saved locally
                </>
              )}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Autosaved projects with history snapshots, intelligent merging, AI editing, and launcher exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mrpack,.zip,.json,.jar,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportFile(file);
              e.target.value = '';
            }}
          />
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                const res = importWorkspaceBackupJson(await file.text());
                if (!res.ok) pushToast('Backup restore failed', 'error', res.message);
              }
              e.target.value = '';
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const json = exportWorkspaceJson();
              triggerBlobDownload(
                new Blob([json], { type: 'application/json' }),
                `modx-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`
              );
              pushToast('Workspace backup exported', 'success');
            }}
            title="Download portable backup of all modpacks"
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </Button>
          <Button variant="ghost" size="sm" onClick={() => backupInputRef.current?.click()} title="Restore modpacks from backup JSON">
            <RotateCcw className="w-3.5 h-3.5" />
            Restore
          </Button>
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Import
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreatePackOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            New modpack
          </Button>
        </div>
      </div>

      {/* Import Preview Modal */}
      {importPreview && (
        <div className="p-4 rounded-lg border border-[var(--accent)]/40 bg-[var(--surface)] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Import preview · {importPreview.format}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {importPreview.packNameHint ?? 'Unnamed import'} · MC {importPreview.minecraftVersionHint ?? '?'} ·{' '}
                {importPreview.loaderHint ?? '?'} · {importPreview.items.length} project reference(s)
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setImportPreview(null)}>
              Cancel
            </Button>
          </div>
          {importPreview.errors.map((err, i) => (
            <p key={i} className="text-xs text-[var(--error)]">{err}</p>
          ))}
          {importPreview.warnings.map((w, i) => (
            <p key={i} className="text-xs text-[var(--warning)]">{w}</p>
          ))}
          {importPreview.items.length > 0 && (
            <div className="max-h-40 overflow-y-auto text-xs text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded p-2.5 bg-[var(--bg)] space-y-1 font-mono">
              {importPreview.items.slice(0, 25).map((item, i) => (
                <div key={i} className="truncate">
                  {item.titleHint} {item.versionHint ? `(${item.versionHint})` : ''}
                </div>
              ))}
              {importPreview.items.length > 25 && (
                <div className="text-[var(--text-muted)]">
                  ...and {importPreview.items.length - 25} more
                </div>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="primary"
              loading={importing}
              disabled={importPreview.errors.length > 0 || importPreview.items.length === 0}
              onClick={confirmImport}
            >
              Match on Modrinth & create pack
            </Button>
          </div>
        </div>
      )}

      {modpacks.length === 0 ? (
        <EmptyState
          icon={<Package className="w-6 h-6" />}
          title="Your studio is empty"
          description="Create a blank modpack, import an existing .mrpack or lockfile, or generate a verified pack with AI Builder."
          action={
            <>
              <Button variant="primary" onClick={() => setCreatePackOpen(true)}>
                Create modpack
              </Button>
              <Button variant="secondary" onClick={() => setRoute('ai-builder')}>
                Open AI Builder
              </Button>
            </>
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
          {/* Pack List */}
          <aside className="xl:col-span-1 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={packSearch}
                onChange={(e) => setPackSearch(e.target.value)}
                placeholder="Search packs..."
                className="w-full h-8 pl-8 pr-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <select
                value={packSort}
                onChange={(e) => setPackSort(e.target.value as typeof packSort)}
                aria-label="Sort modpacks"
                className="h-7 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--text)]"
              >
                <option value="updated">Recent</option>
                <option value="name">Name</option>
                <option value="mods">Most mods</option>
              </select>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPackViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
                  className="inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer"
                  title={packViewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'}
                  aria-label={packViewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'}
                >
                  {packViewMode === 'list' ? <LayoutGrid className="w-3 h-3" /> : <List className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((f) => !f)}
                  className={`inline-flex items-center gap-1 cursor-pointer ${onlyFavorites ? 'text-[var(--accent)] font-medium' : 'hover:text-[var(--text)]'}`}
                  title="Filter favorites"
                >
                  <Heart className={`w-3 h-3 ${onlyFavorites ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowArchived((s) => !s)}
                  className="hover:text-[var(--text)] cursor-pointer text-[11px]"
                >
                  {showArchived ? 'Hide archived' : 'Archived'}
                </button>
              </div>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] px-0.5 tabular-nums">
              {visiblePacks.length} pack(s)
            </div>
            <div className={packViewMode === 'grid' ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
              {visiblePacks.map((pack) => {
                const active = selectedPack?.id === pack.id;
                const isDraft = pack.mods.length === 0 || pack.validationStatus === 'unresolved';
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => {
                      selectPack(pack.id);
                      setSelectedIds([]);
                      setLastResolution(null);
                    }}
                    className={`w-full text-left rounded-lg border transition-colors cursor-pointer ${
                      packViewMode === 'grid' ? 'p-2.5' : 'p-3'
                    } ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`${packViewMode === 'grid' ? 'text-xs' : 'text-sm'} font-semibold text-[var(--text)] truncate flex items-center gap-1.5`}>
                        {pack.favorite && <Heart className="w-3 h-3 text-[var(--accent)] fill-current shrink-0" />}
                        {pack.name}
                      </span>
                      {packViewMode === 'list' && (
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                          {pack.archived ? 'Archived' : isDraft ? 'Draft' : 'Ready'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums flex items-center justify-between gap-1.5">
                      <span className="truncate">{pack.minecraftVersion} · {pack.loader}{packViewMode === 'list' ? ` · ${pack.mods.length}` : ''}</span>
                      {packViewMode === 'list' && (
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">{formatRelativeDate(pack.updatedAt)}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Selected Pack Workspace */}
          {selectedPack && (
            <div className="xl:col-span-3 min-w-0 space-y-5">
              {/* Pack Summary Header */}
              <div className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    {editingName ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (nameDraft.trim()) {
                            updateModpack(selectedPack.id, (p) => ({ ...p, name: nameDraft.trim() }));
                          }
                          setEditingName(false);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          className="h-9 px-2.5 rounded border border-[var(--accent)] bg-[var(--bg)] text-base font-bold text-[var(--text)]"
                        />
                        <Button size="sm" type="submit" variant="primary">
                          Save
                        </Button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2
                          onClick={() => {
                            setNameDraft(selectedPack.name);
                            setEditingName(true);
                          }}
                          title="Click to rename"
                          className="text-xl font-bold text-[var(--text)] cursor-pointer hover:text-[var(--accent)]"
                        >
                          {selectedPack.name}
                        </h2>
                        <CompatibilityText status={selectedPack.validationStatus ?? 'unresolved'} />
                      </div>
                    )}
                    <p className="text-sm text-[var(--text-secondary)] mt-1">
                      {selectedPack.description || 'No description provided.'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                      <span>Minecraft {selectedPack.minecraftVersion}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedPack.loader}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedPack.mods.filter((m) => m.enabled).length} enabled mods</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(totalSize)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedPack.hardwareProfile.name} ({selectedPack.hardwareProfile.allocatedRamMB} MB)</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button variant="primary" size="sm" loading={resolving} onClick={handleResolve}>
                      <RefreshCw className="w-3.5 h-3.5" />
                      Validate
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openAiEditorForPack(selectedPack.id)}
                      title="Open AI Builder targeting this pack"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Edit with AI
                    </Button>
                    {modpacks.length > 1 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const other = modpacks.find((p) => p.id !== selectedPack.id);
                          if (other) {
                            setMergeSourcePackId(other.id);
                            setMergeIncomingMods(other.mods);
                            setMergeSourceLabel(other.name);
                            setMergeModalOpen(true);
                          }
                        }}
                        title="Merge another modpack into this project"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        Merge
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openPlayExportModal(selectedPack.id)}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Play & Export
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRoute('doctor')}
                      title="Open MODX Doctor to diagnose crash logs or repair issues"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Repair
                    </Button>
                    <button
                      type="button"
                      onClick={() =>
                        updateModpack(selectedPack.id, (p) => ({ ...p, favorite: !p.favorite }))
                      }
                      title={selectedPack.favorite ? 'Remove from favorites' : 'Favorite pack'}
                      className="h-8 w-8 flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${selectedPack.favorite ? 'text-[var(--accent)] fill-current' : ''}`} />
                    </button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSimpleMode((s) => !s)}
                      title="Toggle between simplified and advanced project tabs"
                    >
                      {simpleMode ? 'Advanced' : 'Simple'}
                    </Button>
                    <button
                      type="button"
                      onClick={() => duplicateModpack(selectedPack.id)}
                      title="Duplicate pack"
                      className="h-8 w-8 flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateModpack(selectedPack.id, (p) => ({ ...p, archived: !p.archived }))
                      }
                      title={selectedPack.archived ? 'Restore pack' : 'Archive pack'}
                      className="h-8 w-8 flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(selectedPack.id)}
                      title="Delete pack"
                      className="h-8 w-8 flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--error)] hover:bg-[var(--error-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {mergeModalOpen && selectedPack && mergeIncomingMods && (
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[var(--text-muted)]">Source to merge:</span>
                    <select
                      value={mergeSourcePackId ?? ''}
                      onChange={(e) => {
                        const chosen = modpacks.find((p) => p.id === e.target.value);
                        if (chosen) {
                          setMergeSourcePackId(chosen.id);
                          setMergeIncomingMods(chosen.mods);
                          setMergeSourceLabel(chosen.name);
                        }
                      }}
                      className="h-7 px-2 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                    >
                      {modpacks
                        .filter((p) => p.id !== selectedPack.id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.minecraftVersion} · {p.loader} · {p.mods.length} mods)
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                {mergeModalOpen && selectedPack && mergeIncomingMods && (
                  <MergePackModal
                    open={mergeModalOpen}
                    targetPack={selectedPack}
                    incomingMods={mergeIncomingMods}
                    sourceLabel={mergeSourceLabel}
                    onClose={() => {
                      setMergeModalOpen(false);
                      setMergeIncomingMods(null);
                    }}
                    onApply={(mergedPack, addedCount) => {
                      replaceModpack(
                        mergedPack,
                        `Merged "${mergeSourceLabel}" into "${selectedPack.name}"`,
                        `+${addedCount} mod(s) · rollback snapshot saved`
                      );
                      pushToast(`Merged ${addedCount} mod(s)`, 'success', 'Pre-merge snapshot created in Snapshots.');
                    }}
                  />
                )}

                {/* Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] -mb-5 pb-0">
                  {(
                    [
                      { id: 'mods', label: `Installed (${selectedPack.mods.length})`, icon: Package },
                      { id: 'content', label: 'Worlds & Assets', icon: Globe },
                      { id: 'hosting', label: 'Hosting', icon: Server },
                      { id: 'guide', label: 'Install Guide', icon: BookOpen },
                      ...(!simpleMode
                        ? [
                            { id: 'graph' as const, label: 'Dependency graph', icon: GitBranch },
                            { id: 'snapshots' as const, label: `Snapshots (${selectedPack.snapshots.length})`, icon: History },
                            { id: 'progression' as const, label: 'Progression', icon: BookOpen },
                          ]
                        : []),
                      { id: 'export', label: 'Export', icon: Download },
                    ] as Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }>
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                          tab === t.id
                            ? 'border-[var(--accent)] text-[var(--text)]'
                            : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Resolution conflicts panel */}
              {lastResolution && lastResolution.conflicts.length > 0 && (
                <div className="p-4 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] space-y-2">
                  <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-[var(--warning)]" />
                    Resolver report ({lastResolution.conflicts.length} item(s), {lastResolution.backtracksUsed} backtrack step(s))
                  </div>
                  <div className="space-y-1.5">
                    {lastResolution.conflicts.map((c) => (
                      <div key={c.id} className="text-xs text-[var(--text-secondary)]">
                        <strong className={c.severity === 'error' ? 'text-[var(--error)]' : 'text-[var(--text)]'}>
                          {c.title}:
                        </strong>{' '}
                        {c.message}{' '}
                        <span className="text-[var(--text-muted)]">({c.verificationStatus})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab: Mods Table */}
              {tab === 'mods' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={modFilter}
                        onChange={(e) => setModFilter(e.target.value)}
                        placeholder="Filter installed mods..."
                        className="w-full h-8 pl-8 pr-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedIds.length > 0 && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => handleBulkToggle(true)}>
                            Enable ({selectedIds.length})
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => handleBulkToggle(false)}>
                            Disable
                          </Button>
                          <Button size="sm" variant="danger" onClick={handleBulkRemove}>
                            Remove
                          </Button>
                        </>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => setRoute('explore')}>
                        <Plus className="w-3.5 h-3.5" />
                        Add mods
                      </Button>
                    </div>
                  </div>

                  {selectedPack.mods.length === 0 ? (
                    <EmptyState
                      icon={<Package className="w-5 h-5" />}
                      title="No mods installed yet"
                      description="Browse live Modrinth projects and add compatible releases directly into this pack."
                      action={
                        <Button variant="primary" size="sm" onClick={() => setRoute('explore')}>
                          Explore Modrinth
                        </Button>
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                            <th className="py-2.5 px-3 w-8">
                              <input
                                type="checkbox"
                                checked={filteredMods.length > 0 && selectedIds.length === filteredMods.length}
                                onChange={(e) =>
                                  setSelectedIds(e.target.checked ? filteredMods.map((m) => m.projectId) : [])
                                }
                                aria-label="Select all mods"
                                className="accent-[var(--accent)]"
                              />
                            </th>
                            <th className="py-2.5 px-3 font-medium">
                              <button
                                type="button"
                                onClick={() => {
                                  if (sortCol === 'title') setSortAsc((a) => !a);
                                  else {
                                    setSortCol('title');
                                    setSortAsc(true);
                                  }
                                }}
                                className="hover:text-[var(--text)] cursor-pointer"
                              >
                                Project {sortCol === 'title' ? (sortAsc ? '↑' : '↓') : ''}
                              </button>
                            </th>
                            <th className="py-2.5 px-3 font-medium">Version</th>
                            <th className="py-2.5 px-3 font-medium">
                              <button
                                type="button"
                                onClick={() => {
                                  if (sortCol === 'role') setSortAsc((a) => !a);
                                  else {
                                    setSortCol('role');
                                    setSortAsc(true);
                                  }
                                }}
                                className="hover:text-[var(--text)] cursor-pointer"
                              >
                                Role {sortCol === 'role' ? (sortAsc ? '↑' : '↓') : ''}
                              </button>
                            </th>
                            <th className="py-2.5 px-3 font-medium">Status</th>
                            <th className="py-2.5 px-3 font-medium text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  if (sortCol === 'size') setSortAsc((a) => !a);
                                  else {
                                    setSortCol('size');
                                    setSortAsc(false);
                                  }
                                }}
                                className="hover:text-[var(--text)] cursor-pointer"
                              >
                                Size {sortCol === 'size' ? (sortAsc ? '↑' : '↓') : ''}
                              </button>
                            </th>
                            <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {filteredMods.map((mod) => (
                            <tr key={mod.projectId} className={`hover:bg-[var(--elevated)]/50 ${!mod.enabled ? 'opacity-55' : ''}`}>
                              <td className="py-2.5 px-3">
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(mod.projectId)}
                                  onChange={(e) =>
                                    setSelectedIds((prev) =>
                                      e.target.checked
                                        ? [...prev, mod.projectId]
                                        : prev.filter((id) => id !== mod.projectId)
                                    )
                                  }
                                  aria-label={`Select ${mod.title}`}
                                  className="accent-[var(--accent)]"
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-2.5 min-w-[160px]">
                                  <ModIcon src={mod.iconUrl} alt={mod.title} size="sm" />
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => openProjectDetail(mod.projectId)}
                                      className="font-medium text-[var(--text)] hover:text-[var(--accent)] truncate block cursor-pointer"
                                    >
                                      {mod.title}
                                    </button>
                                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                                      {mod.author}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">
                                {mod.versionNumber}
                                {mod.pinned && <span className="ml-1 text-[var(--accent)]">· pinned</span>}
                              </td>
                              <td className="py-2.5 px-3 text-[var(--text-secondary)]">{mod.installedAs}</td>
                              <td className="py-2.5 px-3">
                                <CompatibilityText status={mod.compatibilityStatus} compact />
                              </td>
                              <td className="py-2.5 px-3 text-right text-[var(--text-secondary)] tabular-nums">
                                {formatBytes(mod.fileSize)}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateModpack(selectedPack.id, (p) => ({
                                        ...p,
                                        mods: p.mods.map((m) =>
                                          m.projectId === mod.projectId ? { ...m, enabled: !m.enabled } : m
                                        ),
                                      }))
                                    }
                                    className="px-2 py-1 rounded text-[11px] text-[var(--text-secondary)] hover:bg-[var(--elevated)] cursor-pointer"
                                  >
                                    {mod.enabled ? 'Disable' : 'Enable'}
                                  </button>
                                  <button
                                    type="button"
                                    title={mod.pinned ? 'Unpin version' : 'Pin version'}
                                    onClick={() =>
                                      updateModpack(selectedPack.id, (p) => ({
                                        ...p,
                                        mods: p.mods.map((m) =>
                                          m.projectId === mod.projectId ? { ...m, pinned: !m.pinned } : m
                                        ),
                                      }))
                                    }
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                                  >
                                    {mod.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    title="Remove"
                                    onClick={() => removeModFromPack(selectedPack.id, mod.projectId)}
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Worlds & Assets */}
              {tab === 'content' && <StudioAssetsPanel pack={selectedPack} />}

              {/* Tab: Hosting */}
              {tab === 'hosting' && <StudioHostingPanel pack={selectedPack} />}

              {/* Tab: Reopenable Installation Guide */}
              {tab === 'guide' && <ManualInstallWizard pack={selectedPack} />}

              {/* Tab: Interactive SVG Dependency Graph */}
              {tab === 'graph' && (
                <div className="space-y-4">
                  {categoryBreakdown.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--text-secondary)]">Composition:</span>
                      {categoryBreakdown.map(([cat, count]) => (
                        <span key={cat} className="capitalize">
                          {cat} ({count})
                        </span>
                      ))}
                    </div>
                  )}
                  <DependencyGraph mods={selectedPack.mods} onOpenProject={openProjectDetail} />
                </div>
              )}

              {/* Tab: Snapshots */}
              {tab === 'snapshots' && (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        updateModpack(selectedPack.id, (p) => p, 'Manual snapshot');
                        pushToast('Snapshot saved', 'success');
                      }}
                    >
                      <History className="w-3.5 h-3.5" />
                      Create snapshot
                    </Button>
                  </div>
                  {selectedPack.snapshots.length === 0 ? (
                    <EmptyState
                      icon={<History className="w-5 h-5" />}
                      title="No snapshots yet"
                      description="MODX automatically captures snapshots before major edits and removals so you can roll back safely."
                    />
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                      {selectedPack.snapshots.map((snap) => {
                        const diffCount = snap.mods.length - selectedPack.mods.length;
                        return (
                          <div key={snap.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                            <div>
                              <div className="text-sm font-medium text-[var(--text)]">{snap.description}</div>
                              <div className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                                {formatShortDate(snap.createdAt)} ({formatRelativeDate(snap.createdAt)}) · MC {snap.minecraftVersion} ·{' '}
                                {snap.loader} · {snap.mods.length} mods
                                {diffCount !== 0 && ` (${diffCount > 0 ? `+${diffCount}` : diffCount} vs current)`}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => restoreSnapshot(selectedPack.id, snap.id)}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Progression */}
              {tab === 'progression' && (
                <div className="space-y-4">
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!selectedPack.progression?.length}
                      onClick={() =>
                        downloadTextFile(
                          exportProgressionMarkdown(selectedPack),
                          `${slugName}-progression.md`,
                          'Markdown guide',
                          'text/markdown'
                        )
                      }
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Markdown
                    </Button>
                  </div>
                  {!selectedPack.progression || selectedPack.progression.length === 0 ? (
                    <EmptyState
                      icon={<BookOpen className="w-5 h-5" />}
                      title="No progression guide attached"
                      description="Generate a pack in AI Builder to attach structured gameplay progression stages based on your pack theme."
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {selectedPack.progression.map((stage) => (
                        <div
                          key={stage.stage}
                          className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2"
                        >
                          <div className="text-xs font-medium text-[var(--accent)]">{stage.stage}</div>
                          <h3 className="text-sm font-semibold text-[var(--text)]">{stage.title}</h3>
                          <p className="text-xs text-[var(--text-secondary)]">{stage.summary}</p>
                          <ul className="list-disc pl-4 text-xs text-[var(--text-secondary)] space-y-1">
                            {stage.objectives.map((o, idx) => (
                              <li key={idx}>{o}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Export Center */}
              {tab === 'export' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      title: 'Modrinth Archive (.mrpack)',
                      desc: 'Standard archive for Prism Launcher, Modrinth App, and compatible Java launchers.',
                      icon: FileArchive,
                      action: () => exportPackMrpack(selectedPack, 'full'),
                    },
                    {
                      title: 'Client-only .mrpack',
                      desc: 'Excludes server-only utilities for players joining a shared world.',
                      icon: FileArchive,
                      action: () => exportPackMrpack(selectedPack, 'client'),
                    },
                    {
                      title: 'Server-only .mrpack',
                      desc: 'Excludes client-only rendering and UI mods to avoid dedicated server crashes.',
                      icon: FileArchive,
                      action: () => exportPackMrpack(selectedPack, 'server'),
                    },
                    {
                      title: 'MODX Lockfile (modx.lock.json)',
                      desc: 'Deterministic reproducible record with exact hashes, versions, and dependencies.',
                      icon: FileJson,
                      action: () =>
                        downloadTextFile(
                          JSON.stringify(generateModxLockfile(selectedPack), null, 2),
                          `${slugName}.modx.lock.json`,
                          'MODX Lockfile'
                        ),
                    },
                    {
                      title: 'Universal JSON Manifest',
                      desc: 'Portable launcher-independent JSON describing pack settings and authorized file URLs.',
                      icon: FileJson,
                      action: () =>
                        downloadTextFile(
                          exportUniversalManifest(selectedPack),
                          `${slugName}.manifest.json`,
                          'Universal Manifest'
                        ),
                    },
                    {
                      title: 'CurseForge-compatible Metadata',
                      desc: 'Cross-provider manifest structure referencing pack loader and Modrinth project metadata.',
                      icon: FileJson,
                      action: () =>
                        downloadTextFile(
                          exportCurseForgeCompatibleManifest(selectedPack),
                          `${slugName}.curseforge-meta.json`,
                          'CurseForge Metadata'
                        ),
                    },
                    {
                      title: 'Presentation Card (PNG)',
                      desc: 'Shareable 1200×630 summary card rendered locally with real pack stats and loader metadata.',
                      icon: Download,
                      action: async () => {
                        const { blob, fileName } = await generatePresentationCardBlob(selectedPack);
                        triggerBlobDownload(blob, fileName);
                        recordDownload({
                          packId: selectedPack.id,
                          packName: selectedPack.name,
                          fileName,
                          format: 'Presentation Card PNG',
                          sizeBytes: blob.size,
                          status: 'completed',
                        });
                        pushToast(`Exported ${fileName}`, 'success');
                      },
                    },
                    {
                      title: 'Portable Guide Bundle (modx.guide.json)',
                      desc: 'Schema-validated progression roadmap and mod overview bundle for offline readers.',
                      icon: FileJson,
                      action: () => {
                        const bundle = buildPortableGuideBundle(
                          selectedPack,
                          completedObjectives[selectedPack.id] ?? []
                        );
                        downloadTextFile(
                          JSON.stringify(bundle, null, 2),
                          `${slugName}.modx.guide.json`,
                          'Guide Bundle'
                        );
                      },
                    },
                    {
                      title: 'Offline HTML Guide',
                      desc: 'Standalone escaped HTML progression & mod reference viewable in any browser offline.',
                      icon: BookOpen,
                      action: () => {
                        const bundle = buildPortableGuideBundle(
                          selectedPack,
                          completedObjectives[selectedPack.id] ?? []
                        );
                        downloadTextFile(
                          exportOfflineHtmlGuide(bundle),
                          `${slugName}-offline-guide.html`,
                          'Offline HTML Guide',
                          'text/html;charset=utf-8'
                        );
                      },
                    },
                    {
                      title: 'Vanilla Datapack Guide (.zip)',
                      desc: 'Safe vanilla pack.mcmeta, root advancement, and written guide book function.',
                      icon: FileArchive,
                      action: async () => {
                        const bundle = buildPortableGuideBundle(
                          selectedPack,
                          completedObjectives[selectedPack.id] ?? []
                        );
                        const files = buildVanillaDatapackFiles(bundle);
                        const { blob, fileName } = await exportDatapackZipBlob(files, selectedPack.name);
                        triggerBlobDownload(blob, fileName);
                        recordDownload({
                          packId: selectedPack.id,
                          packName: selectedPack.name,
                          fileName,
                          format: 'Vanilla Datapack Guide',
                          sizeBytes: blob.size,
                          status: 'completed',
                        });
                        pushToast(`Exported ${fileName}`, 'success', 'Copy into saves/<world>/datapacks/');
                      },
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                            <Icon className="w-4 h-4 text-[var(--accent)]" />
                            {item.title}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={item.action}>
                          <Download className="w-3.5 h-3.5" />
                          Export
                        </Button>
                      </div>
                    );
                  })}
                  <div className="sm:col-span-2 p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                    <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                    <span>
                      MODX exports manifests pointing directly to official provider download URLs. It does not redistribute copyrighted mod JARs or Minecraft game binaries.
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete modpack?"
        description="This permanently removes the modpack and its local snapshots from this browser's IndexedDB storage. Export a lockfile first if you want a backup."
        confirmLabel="Delete pack"
        danger
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) deleteModpack(deleteTargetId);
          setDeleteTargetId(null);
        }}
      />
    </div>
  );
};
