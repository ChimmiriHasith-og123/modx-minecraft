import React, { useEffect, useMemo, useState } from 'react';
import { Gauge, Plus, Check, Cpu, Info } from 'lucide-react';
import {
  HARDWARE_PRESETS,
  analyzePackResourceNotes,
  getOptimizationQueriesForLoader,
  recommendSettings,
  type HardwareProfile,
  type ModLoader,
  type ModProjectSummary,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { searchModrinth } from '../lib/modrinthClient.ts';
import { formatDownloads } from '../lib/format.ts';
import { VersionSelect } from '../components/VersionSelect.tsx';
import { Button, ModIcon } from '../components/UI.tsx';

export const BoostPage: React.FC = () => {
  const { selectedPack, updateModpack, addProjectToPack, pushToast } = useWorkspace();

  const [profile, setProfile] = useState<HardwareProfile>(
    selectedPack?.hardwareProfile ?? HARDWARE_PRESETS[1]
  );
  const [targetLoader, setTargetLoader] = useState<ModLoader>(selectedPack?.loader ?? 'fabric');
  const [targetMc, setTargetMc] = useState<string>(selectedPack?.minecraftVersion ?? '1.21.1');
  const [suggestions, setSuggestions] = useState<Array<{ reason: string; category: string; project: ModProjectSummary }>>([]);
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  // Honest partial browser hardware detection
  const detectedHints = useMemo(() => {
    if (typeof navigator === 'undefined') return null;
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      cores: navigator.hardwareConcurrency || null,
      approxMemoryGB: nav.deviceMemory || null,
      platform: navigator.platform || 'Browser',
    };
  }, []);

  useEffect(() => {
    if (selectedPack) {
      setProfile(selectedPack.hardwareProfile);
      setTargetLoader(selectedPack.loader);
      setTargetMc(selectedPack.minecraftVersion);
    }
  }, [selectedPack?.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const queries = getOptimizationQueriesForLoader(targetLoader, profile.priority);
    Promise.all(
      queries.map(async (q) => {
        try {
          const res = await searchModrinth({
            query: q.query,
            projectType: 'mod',
            loader: targetLoader,
            mcVersion: targetMc,
            index: 'downloads',
            limit: 1,
          });
          if (!res.hits[0]) return null;
          return { reason: q.reason, category: q.category, project: res.hits[0] };
        } catch {
          return null;
        }
      })
    )
      .then((list) => {
        if (active) setSuggestions(list.filter(Boolean) as typeof suggestions);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetLoader, targetMc, profile.priority]);

  const settingsRec = recommendSettings(profile, targetMc);
  const resourceNotes = selectedPack ? analyzePackResourceNotes(selectedPack.mods, profile) : [];

  const handleSaveProfileToPack = () => {
    if (!selectedPack) return;
    updateModpack(selectedPack.id, (p) => ({ ...p, hardwareProfile: profile }));
    pushToast('Saved hardware profile to modpack', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">MODX Boost</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Hardware-aware optimization recommendations tailored to your RAM allocation and loader.
          </p>
        </div>
        {selectedPack && (
          <Button size="sm" variant="primary" onClick={handleSaveProfileToPack}>
            Save profile to {selectedPack.name}
          </Button>
        )}
      </div>

      {/* Device Presets */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {HARDWARE_PRESETS.map((preset) => {
            const active = profile.deviceType === preset.deviceType;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setProfile(preset)}
                className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg)] hover:border-[var(--border)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text)] leading-tight">{preset.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-1">
                  {preset.allocatedRamMB} MB heap
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Total system RAM (MB)
            </label>
            <input
              type="number"
              min={1024}
              max={131072}
              step={512}
              value={profile.systemRamMB}
              onChange={(e) => setProfile({ ...profile, systemRamMB: Number(e.target.value) || 4096 })}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Allocated Minecraft RAM (MB)
            </label>
            <input
              type="number"
              min={1024}
              max={32768}
              step={256}
              value={profile.allocatedRamMB}
              onChange={(e) => setProfile({ ...profile, allocatedRamMB: Number(e.target.value) || 2048 })}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Minecraft version
            </label>
            <VersionSelect
              value={targetMc}
              onChange={(v) => setTargetMc(v)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Loader
            </label>
            <select
              value={targetLoader}
              onChange={(e) => setTargetLoader(e.target.value as ModLoader)}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="fabric">Fabric</option>
              <option value="neoforge">NeoForge</option>
              <option value="forge">Forge</option>
              <option value="quilt">Quilt</option>
            </select>
          </div>
        </div>

        {detectedHints && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span>
              Partial browser detection: {detectedHints.cores ? `${detectedHints.cores} logical CPU cores` : 'CPU unknown'} ·{' '}
              {detectedHints.approxMemoryGB ? `~${detectedHints.approxMemoryGB} GB reported device memory` : 'Memory not exposed by browser'}.
              Adjust manually above for your actual gaming device.
            </span>
          </div>
        )}
      </section>

      {/* Video & Java Recommendations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
          <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[var(--accent)]" />
            Recommended video & Java settings
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            {[
              ['Render distance', settingsRec.renderDistance],
              ['Simulation distance', settingsRec.simulationDistance],
              ['Graphics', settingsRec.graphics],
              ['Particles', settingsRec.particles],
              ['Clouds', settingsRec.clouds],
              ['Entity distance', settingsRec.entityDistance],
              ['Shaders', settingsRec.shaders],
              ['Java runtime', settingsRec.javaVersion],
            ].map(([label, val]) => (
              <div key={label} className="p-2.5 rounded-md bg-[var(--bg)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">{label}</dt>
                <dd className="text-[var(--text)] font-medium mt-0.5">{val}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{settingsRec.jvmFlagsNote}</p>
        </div>

        <div className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
          <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
            <Info className="w-4 h-4 text-[var(--info)]" />
            Pack resource considerations
          </h2>
          {selectedPack ? (
            <ul className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
              {resourceNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Create or select a modpack in Studio to inspect mod-count, worldgen, entity, and RAM allocation considerations.
            </p>
          )}
          <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
            MODX labels estimates honestly and never fabricates FPS benchmarks.
          </div>
        </div>
      </section>

      {/* Android / Mobile Considerations (PojavLauncher & MJ Launcher) */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Android considerations (PojavLauncher & MJ Launcher)
          </h2>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-muted)]">
            Manual guidance · No Android APK claimed
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[var(--text-secondary)]">
          <div className="p-3 rounded-md bg-[var(--bg)] border border-[var(--border-subtle)] space-y-1">
            <div className="font-semibold text-[var(--text)]">RAM budget</div>
            <p className="leading-relaxed">
              Leave at least 2–3 GB free for Android OS. On 6 GB devices, start near 2048 MB heap; avoid heavy desktop-sized modpacks.
            </p>
          </div>
          <div className="p-3 rounded-md bg-[var(--bg)] border border-[var(--border-subtle)] space-y-1">
            <div className="font-semibold text-[var(--text)]">Renderer & shaders</div>
            <p className="leading-relaxed">
              Mobile GPU drivers differ from desktop OpenGL. Test without shaders first, use Fast graphics, and lower render distance (6–8 chunks).
            </p>
          </div>
          <div className="p-3 rounded-md bg-[var(--bg)] border border-[var(--border-subtle)] space-y-1">
            <div className="font-semibold text-[var(--text)]">Scoped storage & Java</div>
            <p className="leading-relaxed">
              Use your launcher’s built-in file picker rather than assuming a universal Android/data path. Match Java runtime to your Minecraft version.
            </p>
          </div>
        </div>
      </section>

      {/* Compatible Optimization Mods from Live Modrinth */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[var(--text)]">
          Compatible optimization mods ({targetLoader} · MC {targetMc})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] animate-pulse" />
              ))
            : suggestions.map(({ reason, category, project }) => {
                const installed = Boolean(selectedPack?.mods.some((m) => m.projectId === project.id));
                return (
                  <div
                    key={project.id}
                    className="modx-card-hover p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <ModIcon src={project.icon_url} alt={project.title} size="md" className="modx-artwork" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[var(--text)] truncate">{project.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {category} · {formatDownloads(project.downloads)} downloads
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-2.5 leading-relaxed">{reason}</p>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant={installed ? 'secondary' : 'primary'}
                        loading={addingId === project.id}
                        onClick={async () => {
                          setAddingId(project.id);
                          await addProjectToPack(selectedPack?.id ?? null, project, undefined, {
                            installedAs: 'optimization',
                            resolveDeps: true,
                          });
                          setAddingId(null);
                        }}
                      >
                        {installed ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                            Installed
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            Add to pack
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
        </div>
      </section>
    </div>
  );
};
