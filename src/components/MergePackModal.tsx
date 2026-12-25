import React, { useMemo, useState } from 'react';
import {
  X,
  GitMerge,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  PackagePlus,
  Layers,
} from 'lucide-react';
import {
  applyModpackMerge,
  planModpackMerge,
  type Modpack,
  type PackModEntry,
} from '../../packages/core/index.ts';
import { Button, ModIcon } from './UI.tsx';
import { formatBytes } from '../lib/format.ts';

interface MergePackModalProps {
  open: boolean;
  targetPack: Modpack;
  incomingMods: PackModEntry[];
  sourceLabel: string;
  onClose: () => void;
  onApply: (mergedPack: Modpack, addedCount: number) => void;
}

export const MergePackModal: React.FC<MergePackModalProps> = ({
  open,
  targetPack,
  incomingMods,
  sourceLabel,
  onClose,
  onApply,
}) => {
  const plan = useMemo(
    () => planModpackMerge(targetPack, incomingMods, { sourceLabel }),
    [targetPack, incomingMods, sourceLabel]
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(plan.newMods.map((m) => m.projectId))
  );
  const [versionChoices, setVersionChoices] = useState<Record<string, 'keep-existing' | 'use-incoming'>>({});

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const errorCount = plan.conflicts.filter((c) => c.severity === 'error').length;

  const handleConfirm = () => {
    const merged = applyModpackMerge(targetPack, plan, selectedIds, versionChoices);
    onApply(merged, selectedIds.size);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="merge-pack-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div>
            <h2 id="merge-pack-heading" className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-[var(--accent)]" />
              Intelligent Merge Preview
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Merging <strong className="text-[var(--text)]">{sourceLabel}</strong> into{' '}
              <strong className="text-[var(--text)]">{targetPack.name}</strong> ({targetPack.minecraftVersion} · {targetPack.loader}).
              A rollback snapshot is created automatically before applying.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close merge preview"
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Summary counts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
              <div className="text-[var(--text-muted)]">New mods</div>
              <div className="text-lg font-semibold text-[var(--accent)] tabular-nums">{plan.newMods.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
              <div className="text-[var(--text-muted)]">Duplicates</div>
              <div className="text-lg font-semibold text-[var(--text)] tabular-nums">{plan.duplicates.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
              <div className="text-[var(--text-muted)]">Missing deps</div>
              <div className="text-lg font-semibold text-[var(--warning)] tabular-nums">{plan.missingDependencies.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
              <div className="text-[var(--text-muted)]">Conflicts</div>
              <div className={`text-lg font-semibold tabular-nums ${errorCount > 0 ? 'text-[var(--error)]' : 'text-[var(--text)]'}`}>
                {plan.conflicts.length}
              </div>
            </div>
          </div>

          {/* Conflicts & warnings */}
          {plan.conflicts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Conflicts & compatibility notes
              </h3>
              <div className="space-y-2">
                {plan.conflicts.map((c) => (
                  <div
                    key={c.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      c.severity === 'error'
                        ? 'border-[var(--error)]/40 bg-[var(--error-soft)]'
                        : c.severity === 'warning'
                        ? 'border-[var(--warning)]/40 bg-[var(--warning-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg)]'
                    }`}
                  >
                    <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {c.title}
                    </div>
                    <p className="text-[var(--text-secondary)]">{c.detail}</p>
                    <p className="text-[var(--text-muted)]">Recommendation: {c.recommendation}</p>
                    {c.kind === 'version-conflict' && c.existingMod && c.incomingMod && (
                      <div className="flex flex-wrap gap-3 pt-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                          <input
                            type="radio"
                            name={`ver-${c.existingMod.projectId}`}
                            checked={(versionChoices[c.existingMod.projectId] ?? 'keep-existing') === 'keep-existing'}
                            onChange={() =>
                              setVersionChoices((prev) => ({
                                ...prev,
                                [c.existingMod!.projectId]: 'keep-existing',
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          Keep existing ({c.existingMod.versionNumber})
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text)]">
                          <input
                            type="radio"
                            name={`ver-${c.existingMod.projectId}`}
                            checked={versionChoices[c.existingMod.projectId] === 'use-incoming'}
                            onChange={() =>
                              setVersionChoices((prev) => ({
                                ...prev,
                                [c.existingMod!.projectId]: 'use-incoming',
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          Use incoming ({c.incomingMod.versionNumber})
                        </label>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing dependencies notice */}
          {plan.missingDependencies.length > 0 && (
            <div className="p-3 rounded-lg border border-[var(--warning)]/30 bg-[var(--bg)] text-xs space-y-1">
              <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--warning)]" />
                Required dependencies to resolve after merge ({plan.missingDependencies.length})
              </div>
              <p className="text-[var(--text-secondary)]">
                Run <strong>Validate</strong> in Studio after merging to resolve:{' '}
                {plan.missingDependencies
                  .slice(0, 6)
                  .map((d) => `${d.projectId} (for ${d.requiredByTitle})`)
                  .join(', ')}
                {plan.missingDependencies.length > 6 ? '…' : ''}.
              </p>
            </div>
          )}

          {/* Selectable new mods */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <PackagePlus className="w-3.5 h-3.5" />
                New mods to add ({selectedIds.size}/{plan.newMods.length})
              </h3>
              {plan.newMods.length > 0 && (
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(plan.newMods.map((m) => m.projectId)))}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            {plan.newMods.length === 0 ? (
              <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] text-xs text-[var(--text-muted)]">
                All incoming mods are already present in {targetPack.name}.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {plan.newMods.map((mod) => {
                  const checked = selectedIds.has(mod.projectId);
                  return (
                    <label
                      key={mod.projectId}
                      className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(mod.projectId)}
                        className="accent-[var(--accent)]"
                      />
                      <ModIcon src={mod.iconUrl} alt={mod.title} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[var(--text)] truncate">{mod.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                          {mod.versionNumber} · {mod.provider} · {formatBytes(mod.fileSize)}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {plan.duplicates.length > 0 && (
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>
                {plan.duplicates.length} duplicate mod(s) detected and preserved without overwriting pinned versions.
              </span>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 bg-[var(--bg)]/60">
          <div className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
            Pre-merge rollback snapshot guaranteed
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={selectedIds.size === 0 && Object.values(versionChoices).every((v) => v !== 'use-incoming')}
              onClick={handleConfirm}
            >
              <GitMerge className="w-3.5 h-3.5" />
              Apply merge ({selectedIds.size} new)
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
