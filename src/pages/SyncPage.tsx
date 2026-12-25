import React, { useMemo, useState } from 'react';
import { Users, Plus, Trash2, Download, Server, Laptop, Smartphone, ExternalLink, Info } from 'lucide-react';
import {
  HOSTING_PROVIDERS,
  MCSRVR_IDENTIFICATION_NOTE,
  splitPackForMultiplayer,
  type SyncPlayerProfile,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, EmptyState } from '../components/UI.tsx';

export const SyncPage: React.FC = () => {
  const { modpacks, selectedPack, selectPack, exportPackMrpack, openPlayExportModal, setRoute } = useWorkspace();

  const [players, setPlayers] = useState<SyncPlayerProfile[]>([
    {
      id: 'p-1',
      nickname: 'Player A',
      platform: 'windows',
      systemRamMB: 16384,
      allocatedRamMB: 6144,
      hardwareTier: 'high-end-pc',
      preferVisuals: true,
    },
    {
      id: 'p-2',
      nickname: 'Player B',
      platform: 'windows',
      systemRamMB: 8192,
      allocatedRamMB: 3072,
      hardwareTier: 'low-end-pc',
      preferVisuals: false,
    },
    {
      id: 'p-3',
      nickname: 'Player C',
      platform: 'android-launcher',
      systemRamMB: 4096,
      allocatedRamMB: 1792,
      hardwareTier: 'android-launcher',
      preferVisuals: false,
    },
  ]);

  const split = useMemo(
    () => (selectedPack ? splitPackForMultiplayer(selectedPack, players) : null),
    [selectedPack, players]
  );

  const addPlayer = () => {
    setPlayers((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}`,
        nickname: `Player ${prev.length + 1}`,
        platform: 'windows',
        systemRamMB: 8192,
        allocatedRamMB: 4096,
        hardwareTier: 'mid-range-pc',
        preferVisuals: false,
      },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">MODX Sync</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Generate matching multiplayer manifests across gaming PCs, low-end laptops, and Android Java launchers.
          </p>
        </div>
        {modpacks.length > 0 && (
          <select
            value={selectedPack?.id ?? ''}
            onChange={(e) => selectPack(e.target.value)}
            className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
          >
            {modpacks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.minecraftVersion} · {p.loader})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Player Configuration */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text)]">Group devices</h2>
          <Button size="sm" variant="secondary" onClick={addPlayer}>
            <Plus className="w-3.5 h-3.5" />
            Add player
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {players.map((pl) => {
            const Icon = pl.hardwareTier === 'android-launcher' ? Smartphone : Laptop;
            return (
              <div
                key={pl.id}
                className="p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <input
                      type="text"
                      value={pl.nickname}
                      onChange={(e) =>
                        setPlayers((prev) =>
                          prev.map((x) => (x.id === pl.id ? { ...x, nickname: e.target.value } : x))
                        )
                      }
                      className="bg-transparent text-sm font-semibold text-[var(--text)] focus:outline-none border-b border-transparent focus:border-[var(--accent)] min-w-0 flex-1"
                    />
                  </div>
                  {players.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPlayers((prev) => prev.filter((x) => x.id !== pl.id))}
                      className="text-[var(--text-muted)] hover:text-[var(--error)] p-1 cursor-pointer"
                      aria-label="Remove player"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={pl.hardwareTier}
                  onChange={(e) => {
                    const tier = e.target.value as SyncPlayerProfile['hardwareTier'];
                    const ram = tier === 'android-launcher' ? 1792 : tier === 'low-end-pc' ? 2560 : tier === 'high-end-pc' ? 6144 : 4096;
                    setPlayers((prev) =>
                      prev.map((x) =>
                        x.id === pl.id
                          ? { ...x, hardwareTier: tier, allocatedRamMB: ram, platform: tier === 'android-launcher' ? 'android-launcher' : 'windows' }
                          : x
                      )
                    );
                  }}
                  className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                >
                  <option value="high-end-pc">Gaming PC</option>
                  <option value="gaming-laptop">Gaming Laptop</option>
                  <option value="mid-range-pc">Mid-range PC</option>
                  <option value="low-end-pc">Low-end Laptop</option>
                  <option value="android-launcher">Android Java Launcher</option>
                </select>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="text-[var(--text-muted)]">Heap MB:</label>
                  <input
                    type="number"
                    min={1024}
                    max={32768}
                    step={256}
                    value={pl.allocatedRamMB}
                    onChange={(e) =>
                      setPlayers((prev) =>
                        prev.map((x) =>
                          x.id === pl.id ? { ...x, allocatedRamMB: Number(e.target.value) || 2048 } : x
                        )
                      )
                    }
                    className="w-24 h-7 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] tabular-nums"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pl.preferVisuals}
                    onChange={(e) =>
                      setPlayers((prev) =>
                        prev.map((x) => (x.id === pl.id ? { ...x, preferVisuals: e.target.checked } : x))
                      )
                    }
                    className="accent-[var(--accent)]"
                  />
                  Include heavy optional visuals
                </label>
              </div>
            );
          })}
        </div>
      </section>

      {!selectedPack ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="Select or create a modpack first"
          description="MODX Sync splits an existing modpack into a shared server manifest plus device-specific client archives."
          action={
            <Button variant="primary" size="sm" onClick={() => setRoute('modpacks')}>
              Open Studio
            </Button>
          }
        />
      ) : (
        split && (
          <div className="space-y-5">
            {/* Shared Breakdown Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <div className="text-xs text-[var(--text-muted)]">Shared required gameplay</div>
                <div className="text-2xl font-bold text-[var(--text)] tabular-nums mt-1">
                  {split.sharedRequired.length}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Preserved identically for all players so server handshakes stay aligned.
                </p>
              </div>
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <div className="text-xs text-[var(--text-muted)]">Server-only mods</div>
                <div className="text-2xl font-bold text-[var(--text)] tabular-nums mt-1">
                  {split.serverOnly.length}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Included only in the dedicated server export.
                </p>
              </div>
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <div className="text-xs text-[var(--text-muted)]">Client-only optional</div>
                <div className="text-2xl font-bold text-[var(--text)] tabular-nums mt-1">
                  {split.clientOnlyOptional.length}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Filtered per device profile without breaking multiplayer.
                </p>
              </div>
            </div>

            {/* Export Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 rounded-lg border border-[var(--accent)]/40 bg-[var(--surface)] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <Server className="w-4 h-4 text-[var(--accent)]" />
                    Shared Server Manifest
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Contains {split.sharedRequired.length + split.serverOnly.length} server-safe project(s). Client-only mods excluded.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    exportPackMrpack(selectedPack, 'server', [...split.sharedRequired, ...split.serverOnly])
                  }
                >
                  <Download className="w-3.5 h-3.5" />
                  Export server .mrpack
                </Button>
              </div>

              {split.playerRecommendations.map((rec) => (
                <div
                  key={rec.player.id}
                  className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text)]">{rec.player.nickname}</span>
                      <span className="text-xs text-[var(--text-muted)] tabular-nums">
                        {rec.includedMods.length} mods
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs text-[var(--text-secondary)]">
                      {rec.notes.map((n, i) => (
                        <p key={i}>{n}</p>
                      ))}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      exportPackMrpack(selectedPack, 'client', rec.includedMods)
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export client for {rec.player.nickname}
                  </Button>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Multiplayer metadata alignment reduces mismatch risk, but runtime testing on the target server and devices is still recommended before starting a long-term world.
            </p>
          </div>
        )
      )}

      {/* Hosting Hub — Verified Provider Capability Comparison */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
              <Server className="w-4 h-4 text-[var(--accent)]" />
              Hosting Hub
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Verified official capabilities and published limits. MODX never collects hosting passwords or fakes live deployment telemetry.
            </p>
          </div>
          {selectedPack && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => openPlayExportModal(selectedPack.id)}
            >
              Play & Export for Host
            </Button>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)]">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-[var(--bg)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Provider</th>
                <th className="py-2.5 px-3 font-medium">RAM (Published)</th>
                <th className="py-2.5 px-3 font-medium">Storage</th>
                <th className="py-2.5 px-3 font-medium">Custom Upload</th>
                <th className="py-2.5 px-3 font-medium">Official API</th>
                <th className="py-2.5 px-3 font-medium">Export Path</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {HOSTING_PROVIDERS.map((h) => (
                <tr key={h.id} className="hover:bg-[var(--elevated)]/40">
                  <td className="py-2.5 px-3">
                    <a
                      href={h.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[var(--text)] hover:text-[var(--accent)] inline-flex items-center gap-1"
                    >
                      {h.name}
                      <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
                    </a>
                    <div className="text-[11px] text-[var(--text-muted)]">{h.sleepBehavior}</div>
                  </td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)] tabular-nums">
                    {h.publishedFreeRamMB
                      ? `Free ${Math.round(h.publishedFreeRamMB / 1024)} GB`
                      : h.maxRamMB
                      ? `2–${Math.round(h.maxRamMB / 1024)} GB (paid)`
                      : 'Custom'}
                  </td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)] tabular-nums">
                    {h.publishedStorageGB ? `${h.publishedStorageGB} GB` : 'Varies'}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                        h.customModpackUpload === 'verified'
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : h.customModpackUpload === 'unsupported'
                          ? 'bg-[var(--error)]/15 text-[var(--error)]'
                          : 'bg-[var(--warning)]/15 text-[var(--warning)]'
                      }`}
                    >
                      {h.customModpackUpload === 'verified'
                        ? h.maxModpackUploadMB
                          ? `Yes (≤${h.maxModpackUploadMB} MB)`
                          : 'Supported'
                        : h.customModpackUpload === 'unsupported'
                        ? 'No (catalog only)'
                        : 'Partial'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)] capitalize">{h.officialApi}</td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                    {h.exportStrategy === 'catalog-checklist'
                      ? 'Exact checklist'
                      : h.exportStrategy === 'mrpack-import'
                      ? '.mrpack import'
                      : 'Server ZIP'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{MCSRVR_IDENTIFICATION_NOTE}</span>
        </p>
      </section>
    </div>
  );
};

