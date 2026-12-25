import React, { useEffect, useState } from 'react';
import { X, Layers, AlertTriangle, CheckCircle2, Plus, ExternalLink, Loader2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { getUnifiedProjectVersions, modrinthResolverProvider } from '../lib/modrinthClient.ts';
import { resolveModpack, type ModVersion, type PackModEntry, type ResolutionResult } from '../../packages/core/index.ts';
import { Button, ModIcon } from './UI.tsx';
import { formatBytes } from '../lib/format.ts';

export const AddToPackDrawer: React.FC = () => {
  const {
    addDrawerProject,
    closeAddDrawer,
    modpacks,
    selectedPack,
    selectPack,
    addProjectToPack,
    setCreatePackOpen,
  } = useWorkspace();

  const [targetPackId, setTargetPackId] = useState<string>(selectedPack?.id ?? modpacks[0]?.id ?? '');
  const [versions, setVersions] = useState<ModVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [preview, setPreview] = useState<ResolutionResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!addDrawerProject) return;
    setTargetPackId(selectedPack?.id ?? modpacks[0]?.id ?? '');
  }, [addDrawerProject, selectedPack?.id, modpacks]);

  useEffect(() => {
    if (!addDrawerProject) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAddDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addDrawerProject, closeAddDrawer]);

  const targetPack = modpacks.find((p) => p.id === targetPackId) ?? null;

  // Fetch versions compatible with target pack
  useEffect(() => {
    if (!addDrawerProject) return;
    const ctrl = new AbortController();
    setLoadingVersions(true);
    setError(null);
    setVersions([]);
    setSelectedVersionId('');
    setPreview(null);

    const isAsset =
      addDrawerProject.project_type === 'resourcepack' || addDrawerProject.project_type === 'shader';

    getUnifiedProjectVersions(addDrawerProject.id, {
      loaders: targetPack && !isAsset ? [targetPack.loader] : undefined,
      gameVersions: targetPack ? [targetPack.minecraftVersion] : undefined,
      signal: ctrl.signal,
    })
      .then((list) => {
        setVersions(list);
        const pick = list.find((v) => v.version_type === 'release') ?? list[0];
        if (pick) setSelectedVersionId(pick.id);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Could not fetch compatible releases.');
        }
      })
      .finally(() => setLoadingVersions(false));

    return () => ctrl.abort();
  }, [addDrawerProject, targetPack]);

  const selectedVersion = versions.find((v) => v.id === selectedVersionId) ?? null;

  // Live dependency preview whenever chosen version changes
  useEffect(() => {
    if (!addDrawerProject || !targetPack || !selectedVersion) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewing(true);
    const primaryFile = selectedVersion.files.find((f) => f.primary) ?? selectedVersion.files[0];
    const candidate: PackModEntry = {
      projectId: addDrawerProject.id,
      slug: addDrawerProject.slug,
      title: addDrawerProject.title,
      author: addDrawerProject.author,
      iconUrl: addDrawerProject.icon_url,
      projectType: addDrawerProject.project_type,
      categories: addDrawerProject.categories ?? [],
      provider: addDrawerProject.provider,
      versionId: selectedVersion.id,
      versionNumber: selectedVersion.version_number,
      versionType: selectedVersion.version_type,
      fileName: primaryFile?.filename ?? `${addDrawerProject.slug}-${selectedVersion.version_number}.jar`,
      fileSize: primaryFile?.size ?? 0,
      downloadUrl: primaryFile?.url ?? '',
      hashes: primaryFile?.hashes ?? {},
      clientSide: addDrawerProject.client_side,
      serverSide: addDrawerProject.server_side,
      enabled: true,
      pinned: true,
      installedAs: 'user',
      requiredBy: [],
      dependencies: selectedVersion.dependencies ?? [],
      compatibilityStatus: 'metadata-compatible',
      gameVersions: selectedVersion.game_versions,
      loaders: selectedVersion.loaders,
      datePublished: selectedVersion.date_published,
      license: addDrawerProject.license,
      distributionRestricted: addDrawerProject.distributionRestricted || !primaryFile?.url,
      externalUrl: addDrawerProject.externalUrl,
    };

    const nextMods = [...targetPack.mods.filter((m) => m.projectId !== candidate.projectId), candidate];
    resolveModpack(
      {
        minecraftVersion: targetPack.minecraftVersion,
        loader: targetPack.loader,
        mods: nextMods,
      },
      modrinthResolverProvider
    )
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [addDrawerProject, targetPack, selectedVersion]);

  if (!addDrawerProject) return null;

  const alreadyInstalled = targetPack?.mods.find((m) => m.projectId === addDrawerProject.id);
  const errorConflicts = preview?.conflicts.filter((c) => c.severity === 'error') ?? [];
  const warningConflicts = preview?.conflicts.filter((c) => c.severity === 'warning') ?? [];
  const restricted = addDrawerProject.distributionRestricted || (selectedVersion && !selectedVersion.files[0]?.url);

  const handleApply = async () => {
    setApplying(true);
    if (targetPack) selectPack(targetPack.id);
    const res = await addProjectToPack(
      targetPack?.id ?? null,
      addDrawerProject,
      selectedVersion ?? undefined,
      { resolveDeps: true }
    );
    setApplying(false);
    if (res.ok) closeAddDrawer();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Add ${addDrawerProject.title} to modpack`}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAddDrawer();
      }}
    >
      <div className="w-full max-w-md h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-2xl flex flex-col animate-[modx-drawer-in_190ms_ease-out]">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            <ModIcon src={addDrawerProject.icon_url} alt={addDrawerProject.title} size="md" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--text)] truncate">{addDrawerProject.title}</h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                {addDrawerProject.author} · {addDrawerProject.provider === 'curseforge' ? 'CurseForge' : 'Modrinth'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAddDrawer}
            className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Target Modpack */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Target modpack</label>
              <button
                type="button"
                onClick={() => {
                  closeAddDrawer();
                  setCreatePackOpen(true);
                }}
                className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                + New pack
              </button>
            </div>
            {modpacks.length === 0 ? (
              <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] text-xs text-[var(--text-secondary)]">
                No modpacks yet. Adding will create a new starter pack automatically.
              </div>
            ) : (
              <select
                value={targetPackId}
                onChange={(e) => setTargetPackId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                {modpacks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.minecraftVersion} · {p.loader})
                  </option>
                ))}
              </select>
            )}
            {alreadyInstalled && (
              <p className="mt-1.5 text-[11px] text-[var(--accent)]">
                Currently installed: v{alreadyInstalled.versionNumber}. Selecting another release will update it.
              </p>
            )}
          </div>

          {/* Compatible version selector */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Release version {targetPack ? `(${targetPack.loader} · ${targetPack.minecraftVersion})` : ''}
            </label>
            {loadingVersions ? (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-3">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                Checking compatible releases…
              </div>
            ) : error ? (
              <div className="p-3 rounded-md border border-[var(--error)]/40 bg-[var(--error-soft)] text-xs text-[var(--text-secondary)]">
                {error}
              </div>
            ) : versions.length === 0 ? (
              <div className="p-3 rounded-md border border-[var(--warning)]/40 bg-[var(--warning-soft)] text-xs text-[var(--text-secondary)] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                <span>
                  No matching release found for{' '}
                  {targetPack ? `${targetPack.loader} on Minecraft ${targetPack.minecraftVersion}` : 'this profile'}.
                </span>
              </div>
            ) : (
              <select
                value={selectedVersionId}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] font-mono"
              >
                {versions.map((v) => {
                  const file = v.files.find((f) => f.primary) ?? v.files[0];
                  return (
                    <option key={v.id} value={v.id}>
                      {v.version_number} [{v.version_type}] {file ? `· ${formatBytes(file.size)}` : ''}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {restricted && (
            <div className="p-3 rounded-md border border-[var(--warning)]/40 bg-[var(--warning-soft)] text-xs text-[var(--text-secondary)] space-y-1.5">
              <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)]" />
                External download required
              </div>
              <p>
                This provider restricts direct third-party redistribution of this file. It can be tracked in your modpack metadata, and downloaded directly from its official page.
              </p>
              {addDrawerProject.externalUrl && (
                <a
                  href={addDrawerProject.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                >
                  Open project page <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Dependency Resolution Preview */}
          {targetPack && selectedVersion && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Dependency & Conflict Preview
                </div>
                {previewing && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)]" />}
              </div>

              {!previewing && preview && (
                <>
                  {errorConflicts.length === 0 && warningConflicts.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--accent)]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Metadata-compatible with {targetPack.name}. (Runtime launch not yet tested.)
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {errorConflicts.map((c) => (
                        <div key={c.id} className="text-xs text-[var(--error)] flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{c.message}</span>
                        </div>
                      ))}
                      {warningConflicts.map((c) => (
                        <div key={c.id} className="text-xs text-[var(--warning)] flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{c.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {preview.addedDependencies.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)]">
                      <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Required libraries to add ({preview.addedDependencies.length}):
                      </div>
                      <ul className="space-y-1">
                        {preview.addedDependencies.map((d) => (
                          <li key={d.projectId} className="text-xs text-[var(--text)] flex items-center justify-between gap-2">
                            <span className="truncate">+ {d.title}</span>
                            <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                              {d.versionNumber}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg)]/40 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={closeAddDrawer}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={applying}
            disabled={targetPack ? versions.length === 0 || !selectedVersion : false}
            onClick={handleApply}
          >
            <Plus className="w-3.5 h-3.5" />
            {alreadyInstalled ? 'Update in pack' : 'Add to pack'}
          </Button>
        </div>
      </div>
    </div>
  );
};
