import React, { useMemo, useRef, useState } from 'react';
import {
  Globe,
  Layers,
  Image as ImageIcon,
  Sparkles,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  CheckCircle2,
  Server,
  ExternalLink,
  Info,
  Play,
} from 'lucide-react';
import {
  HOSTING_PROVIDERS,
  MCSRVR_IDENTIFICATION_NOTE,
  createDefaultServerProfile,
  evaluateHostingCompatibility,
  inspectPackAssetZip,
  inspectWorldZip,
  type HostingProviderId,
  type Modpack,
  type ProjectAssetEntry,
  type WorldEntry,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatBytes } from '../lib/format.ts';
import { Button } from './UI.tsx';

export const StudioAssetsPanel: React.FC<{ pack: Modpack }> = ({ pack }) => {
  const { updateModpack, pushToast } = useWorkspace();
  const [worldName, setWorldName] = useState('');
  const [worldSeed, setWorldSeed] = useState('');
  const [worldGenerator, setWorldGenerator] = useState('default');
  const [importNote, setImportNote] = useState<string | null>(null);
  const worldFileRef = useRef<HTMLInputElement>(null);
  const assetFileRef = useRef<HTMLInputElement>(null);
  const [assetKindPick, setAssetKindPick] = useState<'datapack' | 'resourcepack' | 'shader'>('datapack');

  const worlds = pack.worlds ?? [];
  const datapacks = pack.datapacks ?? [];
  const resourcePacks = pack.resourcePacks ?? [];
  const shaders = pack.shaders ?? [];

  const handleAddWorldManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!worldName.trim()) return;
    const entry: WorldEntry = {
      id: `world-${Date.now().toString(36)}`,
      name: worldName.trim(),
      seed: worldSeed.trim() || undefined,
      generator: worldGenerator,
      minecraftVersion: pack.minecraftVersion,
      attachedDatapackIds: [],
      source: 'created',
      addedAt: new Date().toISOString(),
      warning: 'Back up existing worlds before updating mods or Minecraft versions.',
    };
    updateModpack(pack.id, (p) => ({
      ...p,
      worlds: [...(p.worlds ?? []), entry],
    }));
    setWorldName('');
    setWorldSeed('');
    pushToast(`Added world "${entry.name}"`, 'success');
  };

  const handleWorldZip = async (file: File) => {
    try {
      const inspected = await inspectWorldZip(await file.arrayBuffer(), file.name.replace(/\.zip$/i, ''));
      if (inspected.errors.length > 0) {
        pushToast('World import rejected', 'error', inspected.errors[0]);
        return;
      }
      const entry: WorldEntry = {
        id: `world-${Date.now().toString(36)}`,
        name: inspected.worldName || file.name.replace(/\.zip$/i, ''),
        minecraftVersion: pack.minecraftVersion,
        fileName: file.name,
        fileSize: file.size,
        attachedDatapackIds: [],
        source: 'local',
        addedAt: new Date().toISOString(),
        warning: inspected.warnings.join(' '),
      };
      updateModpack(pack.id, (p) => ({
        ...p,
        worlds: [...(p.worlds ?? []), entry],
      }));
      setImportNote(
        `Inspected "${file.name}" safely (no code executed). level.dat: ${inspected.hasLevelDat ? 'found' : 'missing'}, data packs: ${inspected.datapackCount}.`
      );
      pushToast(`Recorded world "${entry.name}"`, 'success');
    } catch (err) {
      pushToast('World inspection failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleAssetZip = async (file: File) => {
    try {
      const inspected = await inspectPackAssetZip(await file.arrayBuffer(), assetKindPick);
      if (inspected.errors.length > 0) {
        pushToast('Asset import rejected', 'error', inspected.errors[0]);
        return;
      }
      const kind = inspected.detectedKind === 'unknown' ? assetKindPick : inspected.detectedKind;
      const listKey = kind === 'datapack' ? 'datapacks' : kind === 'resourcepack' ? 'resourcePacks' : 'shaders';
      const existing = pack[listKey] ?? [];
      const entry: ProjectAssetEntry = {
        id: `${kind}-${Date.now().toString(36)}`,
        kind,
        name: file.name.replace(/\.zip$/i, ''),
        fileName: file.name,
        fileSize: file.size,
        minecraftVersion: pack.minecraftVersion,
        packFormat: inspected.packFormat,
        enabled: true,
        priority: existing.length + 1,
        provider: 'local',
        requiredRenderingDep: inspected.requiredRenderingDep,
        addedAt: new Date().toISOString(),
      };
      updateModpack(pack.id, (p) => ({
        ...p,
        [listKey]: [...(p[listKey] ?? []), entry],
      }));
      setImportNote(
        `Inspected "${file.name}" as ${kind}${inspected.packFormat ? ` (pack_format ${inspected.packFormat})` : ''}. Zero code executed.`
      );
      pushToast(`Added ${kind} "${entry.name}"`, 'success');
    } catch (err) {
      pushToast('Asset inspection failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const moveAsset = (key: 'resourcePacks' | 'shaders' | 'datapacks', id: string, dir: -1 | 1) => {
    updateModpack(pack.id, (p) => {
      const arr = [...(p[key] ?? [])];
      const idx = arr.findIndex((a) => a.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= arr.length) return p;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return {
        ...p,
        [key]: arr.map((item, i) => ({ ...item, priority: i + 1 })),
      };
    });
  };

  const removeAsset = (key: 'resourcePacks' | 'shaders' | 'datapacks', id: string) => {
    updateModpack(pack.id, (p) => ({
      ...p,
      [key]: (p[key] ?? []).filter((a) => a.id !== id),
    }));
  };

  const renderAssetSection = (
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    items: ProjectAssetEntry[],
    listKey: 'datapacks' | 'resourcePacks' | 'shaders',
    kind: 'datapack' | 'resourcepack' | 'shader'
  ) => (
    <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            {icon}
            {title} ({items.length})
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setAssetKindPick(kind);
            assetFileRef.current?.click();
          }}
        >
          <Upload className="w-3.5 h-3.5" />
          Inspect local ZIP
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No {title.toLowerCase()} attached to this project yet.</p>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg)]">
          {items.map((item, idx) => (
            <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-[var(--text)] truncate">
                  {item.name}
                  {item.packFormat !== undefined && (
                    <span className="ml-2 font-mono text-[10px] text-[var(--text-muted)]">
                      format {item.packFormat}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {item.fileName} · {formatBytes(item.fileSize)}
                  {item.requiredRenderingDep ? ` · Requires ${item.requiredRenderingDep}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveAsset(listKey, item.id, -1)}
                  title="Move up priority"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => moveAsset(listKey, item.id, 1)}
                  title="Move down priority"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeAsset(listKey, item.id)}
                  title="Remove"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <input
        ref={worldFileRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleWorldZip(f);
          e.target.value = '';
        }}
      />
      <input
        ref={assetFileRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleAssetZip(f);
          e.target.value = '';
        }}
      />

      {importNote && (
        <div className="px-3.5 py-2.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/25 text-xs text-[var(--text)] flex items-center justify-between gap-2">
          <span>{importNote}</span>
          <button
            type="button"
            onClick={() => setImportNote(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Worlds Section */}
      <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[var(--accent)]" />
              Worlds ({worlds.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Track world seeds, generator profiles, and local save metadata. Existing worlds are never overwritten.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => worldFileRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Inspect world ZIP
          </Button>
        </div>

        <form onSubmit={handleAddWorldManual} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={worldName}
            onChange={(e) => setWorldName(e.target.value)}
            placeholder="World name"
            className="h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
          />
          <input
            type="text"
            value={worldSeed}
            onChange={(e) => setWorldSeed(e.target.value)}
            placeholder="Seed (optional)"
            className="h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] font-mono"
          />
          <select
            value={worldGenerator}
            onChange={(e) => setWorldGenerator(e.target.value)}
            className="h-8 px-2 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
          >
            <option value="default">Default terrain</option>
            <option value="amplified">Amplified</option>
            <option value="large_biomes">Large Biomes</option>
            <option value="flat">Superflat</option>
            <option value="custom">Custom / Terralith</option>
          </select>
          <Button type="submit" size="sm" variant="primary" disabled={!worldName.trim()}>
            Add world entry
          </Button>
        </form>

        {worlds.length > 0 && (
          <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg)]">
            {worlds.map((w) => (
              <div key={w.id} className="px-3 py-2.5 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text)]">
                    {w.name}{' '}
                    <span className="text-[10px] text-[var(--text-muted)]">
                      · {w.source} · {w.minecraftVersion}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {w.seed ? `Seed: ${w.seed} · ` : ''}
                    {w.generator ? `Generator: ${w.generator}` : ''}
                    {w.fileSize ? ` · ${formatBytes(w.fileSize)}` : ''}
                  </div>
                  {w.warning && (
                    <div className="mt-1 text-[11px] text-[var(--warning)] flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      {w.warning}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateModpack(pack.id, (p) => ({
                      ...p,
                      worlds: (p.worlds ?? []).filter((x) => x.id !== w.id),
                    }))
                  }
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                  aria-label="Remove world entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {renderAssetSection(
        'Data packs',
        'World-scoped mechanics checked safely via pack.mcmeta without executing files.',
        <Layers className="w-4 h-4 text-[var(--accent)]" />,
        datapacks,
        'datapacks',
        'datapack'
      )}
      {renderAssetSection(
        'Resource packs',
        'Client-only visual packs (automatically excluded from dedicated server exports).',
        <ImageIcon className="w-4 h-4 text-[#C69AF9]" />,
        resourcePacks,
        'resourcePacks',
        'resourcepack'
      )}
      {renderAssetSection(
        'Shader packs',
        'Client-only shaders (require Iris or Oculus; excluded from dedicated server exports).',
        <Sparkles className="w-4 h-4 text-[#F6CA66]" />,
        shaders,
        'shaders',
        'shader'
      )}
    </div>
  );
};

export const StudioHostingPanel: React.FC<{ pack: Modpack }> = ({ pack }) => {
  const { updateModpack, openPlayExportModal, pushToast } = useWorkspace();
  const initialProfile =
    pack.serverProfile ?? createDefaultServerProfile('falix', pack.minecraftVersion, pack.loader);
  const [providerId, setProviderId] = useState<HostingProviderId>(initialProfile.providerId);
  const [ramMB, setRamMB] = useState(initialProfile.allocatedRamMB);
  const [diskGB, setDiskGB] = useState(initialProfile.storageLimitGB);
  const [players, setPlayers] = useState(initialProfile.expectedPlayers);
  const [address, setAddress] = useState(initialProfile.serverAddress ?? '');
  const [notes, setNotes] = useState(initialProfile.notes ?? '');

  const currentProfile = useMemo(() => {
    const def = createDefaultServerProfile(providerId, pack.minecraftVersion, pack.loader);
    return {
      ...def,
      allocatedRamMB: ramMB,
      storageLimitGB: diskGB,
      expectedPlayers: players,
      serverAddress: address.trim() || undefined,
      notes: notes.trim() || undefined,
      isPublishedDefault: ramMB === def.allocatedRamMB && diskGB === def.storageLimitGB,
    };
  }, [providerId, ramMB, diskGB, players, address, notes, pack.minecraftVersion, pack.loader]);

  const report = useMemo(() => evaluateHostingCompatibility(pack, currentProfile), [pack, currentProfile]);

  const selectProvider = (id: HostingProviderId) => {
    setProviderId(id);
    const def = createDefaultServerProfile(id, pack.minecraftVersion, pack.loader);
    setRamMB(def.allocatedRamMB);
    setDiskGB(def.storageLimitGB);
    setPlayers(def.expectedPlayers);
  };

  const handleSave = () => {
    updateModpack(pack.id, (p) => ({
      ...p,
      projectKind: 'multiplayer',
      serverProfile: currentProfile,
    }));
    pushToast(`Saved ${report.provider.name} server profile`, 'success');
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Server className="w-4 h-4 text-[var(--accent)]" />
              Manual Server Profile
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Never enter hosting passwords here. Published free-tier defaults are marked clearly vs custom allocations.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={handleSave}>
              Save profile
            </Button>
            <Button size="sm" variant="primary" onClick={() => openPlayExportModal(pack.id)}>
              <Play className="w-3.5 h-3.5" />
              Play & Export
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {HOSTING_PROVIDERS.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => selectProvider(h.id)}
              className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                providerId === h.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg)] hover:border-[var(--border)]'
              }`}
            >
              <div className="text-xs font-semibold text-[var(--text)] truncate">{h.name}</div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {h.publishedFreeRamMB ? `Free: ${Math.round(h.publishedFreeRamMB / 1024)} GB RAM` : 'Custom / Paid'}
                {h.publishedStorageGB ? ` · ${h.publishedStorageGB} GB disk` : ''}
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
              Allocated RAM (MB) {currentProfile.isPublishedDefault ? '· default' : '· custom'}
            </label>
            <input
              type="number"
              min={512}
              max={65536}
              step={256}
              value={ramMB}
              onChange={(e) => setRamMB(Number(e.target.value) || 2048)}
              className="w-full h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Storage Limit (GB)</label>
            <input
              type="number"
              min={1}
              max={500}
              value={diskGB}
              onChange={(e) => setDiskGB(Number(e.target.value) || 4)}
              className="w-full h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Expected Players</label>
            <input
              type="number"
              min={1}
              max={100}
              value={players}
              onChange={(e) => setPlayers(Number(e.target.value) || 4)}
              className="w-full h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--text-muted)] mb-1">Server Address (optional)</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="play.example.com"
              className="w-full h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
          </div>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional hosting notes (e.g. plugin/mod constraints, backup schedule)"
          className="w-full h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
        />

        <p className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{MCSRVR_IDENTIFICATION_NOTE}</span>
        </p>
      </div>

      {/* Compatibility Report */}
      <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-[var(--text)]">
            Compatibility Estimate — {report.provider.name}
          </h4>
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded ${
              report.status === 'good'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : report.status === 'caution'
                ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                : 'bg-[var(--error)]/15 text-[var(--error)]'
            }`}
          >
            Estimate: {report.status === 'good' ? 'Good fit' : report.status === 'caution' ? 'Review notes' : 'Constrained'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="font-semibold text-[var(--text)] tabular-nums">~{(report.estimatedServerRamMB / 1024).toFixed(1)} GB</div>
            <div className="text-[10px] text-[var(--text-muted)]">Est. Server RAM</div>
          </div>
          <div className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="font-semibold text-[var(--text)] tabular-nums">~{(report.estimatedDiskMB / 1024).toFixed(1)} GB</div>
            <div className="text-[10px] text-[var(--text-muted)]">Est. Disk</div>
          </div>
          <div className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="font-semibold text-[var(--text)] tabular-nums">{report.sharedModCount + report.serverOnlyCount}</div>
            <div className="text-[10px] text-[var(--text-muted)]">Server Mods</div>
          </div>
          <div className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg)]">
            <div className="font-semibold text-[var(--text)] tabular-nums">{report.clientOnlyExcludedCount}</div>
            <div className="text-[10px] text-[var(--text-muted)]">Client Excluded</div>
          </div>
        </div>

        <div className="space-y-1.5">
          {report.findings.map((f, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
              {f.severity === 'info' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)] shrink-0 mt-0.5" />
              )}
              <span>
                <strong className="text-[var(--text)] font-medium">{f.title}:</strong> {f.detail}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
          <span>Verified against official docs on {report.provider.lastVerified}</span>
          <a
            href={report.provider.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
          >
            Official Docs <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
};
