import React, { useMemo, useState } from 'react';
import {
  Library,
  Heart,
  FolderPlus,
  Trash2,
  Download,
  ExternalLink,
  Search,
  Shield,
  Clock,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { FamiliarityLevel, RecallEventType } from '../lib/storage.ts';
import { formatRelativeDate, triggerBlobDownload } from '../lib/format.ts';
import { Button, ConfirmDialog, EmptyState, ModIcon } from '../components/UI.tsx';

const FAMILIARITY_OPTIONS: Array<{ value: FamiliarityLevel; label: string }> = [
  { value: 'never-played', label: 'Never played' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'familiar', label: 'Familiar' },
  { value: 'experienced', label: 'Experienced' },
  { value: 'mastered', label: 'Mastered' },
  { value: 'not-interested', label: 'Not interested' },
];

type TabId = 'history' | 'favorites' | 'collections';

export const MyModsPage: React.FC = () => {
  const {
    recall,
    favorites,
    collections,
    preferences,
    updatePreferences,
    openProjectDetail,
    toggleFavorite,
    setRecallFamiliarity,
    setRecallNote,
    deleteRecallEntry,
    clearRecallHistory,
    createCollection,
    renameCollection,
    deleteCollection,
    removeFromCollection,
    setRoute,
    pushToast,
  } = useWorkspace();

  const [tab, setTab] = useState<TabId>('history');
  const [query, setQuery] = useState('');
  const [eventFilter, setEventFilter] = useState<'all' | RecallEventType>('all');
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColName, setEditColName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(recall)
      .filter((e) => {
        if (eventFilter !== 'all' && !e.events.includes(eventFilter)) return false;
        if (q && !e.title.toLowerCase().includes(q) && !(e.author ?? '').toLowerCase().includes(q) && !(e.note ?? '').toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated));
  }, [recall, query, eventFilter]);

  const handleExportRecall = () => {
    const blob = new Blob([JSON.stringify({ recall, favorites, collections }, null, 2)], {
      type: 'application/json',
    });
    triggerBlobDownload(blob, 'modx-recall-history.json');
    pushToast('Exported Recall history', 'success');
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    createCollection(newColName, newColDesc);
    setNewColName('');
    setNewColDesc('');
    pushToast('Collection created', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            MODX Recall
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">
            My Mods & Collections
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Private local memory of mods you have viewed, added, rated for familiarity, and organized.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => updatePreferences({ recallEnabled: !preferences.recallEnabled })}
          >
            <Shield className="w-3.5 h-3.5" />
            {preferences.recallEnabled ? 'Tracking: On' : 'Tracking: Paused'}
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportRecall}>
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)} disabled={Object.keys(recall).length === 0}>
            <Trash2 className="w-3.5 h-3.5" />
            Clear history
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--border)] overflow-x-auto">
        {([
          { id: 'history', label: `History (${Object.keys(recall).length})`, icon: Clock },
          { id: 'favorites', label: `Favorites (${favorites.length})`, icon: Heart },
          { id: 'collections', label: `Collections (${collections.length})`, icon: FolderPlus },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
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

      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter history or notes…"
                className="w-full h-9 pl-8 pr-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'viewed', 'added', 'removed'] as const).map((ev) => (
                <button
                  key={ev}
                  type="button"
                  onClick={() => setEventFilter(ev)}
                  className={`px-2.5 h-9 rounded-md text-xs capitalize border cursor-pointer ${
                    eventFilter === ev
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ev}
                </button>
              ))}
            </div>
          </div>

          {entries.length === 0 ? (
            <EmptyState
              icon={<Library className="w-5 h-5" />}
              title="No recall history yet"
              description="Mods you inspect or add to packs will be remembered privately right here so you can tag familiarity and write personal notes."
              action={
                <Button variant="primary" onClick={() => setRoute('explore')}>
                  Explore catalog
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              {entries.map((entry) => (
                <div key={entry.projectId} className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <ModIcon src={entry.iconUrl} alt={entry.title} size="md" />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openProjectDetail(entry.projectId)}
                        className="text-sm font-semibold text-[var(--text)] hover:text-[var(--accent)] truncate block cursor-pointer text-left"
                      >
                        {entry.title}
                      </button>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {entry.provider} · {entry.events.join(', ')} · {formatRelativeDate(entry.lastUpdated)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:w-[430px] shrink-0">
                    <select
                      value={entry.familiarity ?? ''}
                      onChange={(e) =>
                        setRecallFamiliarity(
                          entry.projectId,
                          (e.target.value || undefined) as FamiliarityLevel | undefined
                        )
                      }
                      className="h-8 px-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                    >
                      <option value="">Familiarity…</option>
                      {FAMILIARITY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={entry.note ?? ''}
                      onChange={(e) => setRecallNote(entry.projectId, e.target.value)}
                      placeholder="Personal note…"
                      className="flex-1 min-w-[140px] h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => deleteRecallEntry(entry.projectId)}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                      aria-label={`Delete ${entry.title} from history`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'favorites' && (
        favorites.length === 0 ? (
          <EmptyState
            icon={<Heart className="w-5 h-5" />}
            title="No saved favorites yet"
            description="Tap the heart icon on any mod in Explore or inside its detail view to bookmark it here."
            action={
              <Button variant="primary" onClick={() => setRoute('explore')}>
                Browse mods
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {favorites.map((id) => {
              const rec = recall[id];
              return (
                <div key={id} className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center gap-3">
                  <ModIcon src={rec?.iconUrl} alt={rec?.title ?? id} size="md" />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openProjectDetail(id)}
                      className="text-sm font-semibold text-[var(--text)] hover:text-[var(--accent)] truncate block cursor-pointer text-left"
                    >
                      {rec?.title ?? id}
                    </button>
                    <p className="text-[11px] text-[var(--text-muted)]">{rec?.provider ?? 'Saved project'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(id)}
                    className="p-1.5 text-[var(--error)] hover:bg-[var(--elevated)] rounded cursor-pointer"
                    aria-label="Remove favorite"
                  >
                    <Heart className="w-4 h-4 fill-[var(--error)]" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'collections' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateCollection} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="New collection name (e.g. Cozy Building)"
              className="flex-1 h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
            <input
              type="text"
              value={newColDesc}
              onChange={(e) => setNewColDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="flex-1 h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!newColName.trim()}>
              <FolderPlus className="w-3.5 h-3.5" />
              Create
            </Button>
          </form>

          {collections.length === 0 ? (
            <EmptyState
              icon={<FolderPlus className="w-5 h-5" />}
              title="No collections yet"
              description="Group your favorite mods into custom local lists for future modpacks."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {collections.map((col) => (
                <div key={col.id} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    {editingColId === col.id ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editColName}
                          onChange={(e) => setEditColName(e.target.value)}
                          className="flex-1 h-8 px-2 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            renameCollection(col.id, editColName, col.description);
                            setEditingColId(null);
                          }}
                          className="p-1 text-[var(--accent)] cursor-pointer"
                          aria-label="Save collection name"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingColId(null)}
                          className="p-1 text-[var(--text-muted)] cursor-pointer"
                          aria-label="Cancel rename"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--text)]">{col.name}</h3>
                        {col.description && (
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">{col.description}</p>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingColId(col.id);
                          setEditColName(col.name);
                        }}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        aria-label="Rename collection"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCollection(col.id)}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                        aria-label="Delete collection"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {col.projectIds.length} project(s) · Updated {formatRelativeDate(col.updatedAt)}
                  </div>
                  {col.projectIds.length > 0 && (
                    <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                      {col.projectIds.map((pid) => (
                        <li key={pid} className="py-1.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openProjectDetail(pid)}
                            className="inline-flex items-center gap-1 text-[var(--text)] hover:text-[var(--accent)] truncate cursor-pointer"
                          >
                            {recall[pid]?.title ?? pid}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCollection(col.id, pid)}
                            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Clear Recall history?"
        description="This permanently deletes your local viewed/added mod history, familiarity tags, and personal notes. Your modpacks and favorites are kept."
        confirmLabel="Clear history"
        danger
        onConfirm={() => {
          clearRecallHistory();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
};
