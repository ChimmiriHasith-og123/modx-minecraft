import React, { useRef, useState } from 'react';
import {
  Sparkles,
  ChevronDown,
  ChevronUp,
  Save,
  Download,
  Loader2,
  CheckCircle2,
  XCircle,
  Send,
  AlertTriangle,
  GitMerge,
  Copy,
  X,
} from 'lucide-react';
import {
  HARDWARE_PRESETS,
  resolveModpack,
  type ModLoader,
  type PackModEntry,
  type ProgressionStage,
  type ResolutionResult,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { getProjectVersions, modrinthResolverProvider, searchModrinth } from '../lib/modrinthClient.ts';
import { AI_PRESETS, formatBytes } from '../lib/format.ts';
import { VersionSelect } from '../components/VersionSelect.tsx';
import { MergePackModal } from '../components/MergePackModal.tsx';
import { Button, CompatibilityText, ErrorBanner, ModIcon } from '../components/UI.tsx';

interface AiPlan {
  packName: string;
  description: string;
  recommendedMinecraftVersion: string;
  recommendedLoader: ModLoader;
  selectionRationale: string;
  hardwareNotes: string[];
  searchSlots: Array<{
    query: string;
    categoryHint: string;
    purpose: string;
    priority: 'core' | 'recommended' | 'optimization';
  }>;
  progression: Array<{
    stage: string;
    title: string;
    summary: string;
    objectives: string[];
  }>;
}

interface GeneratedResult {
  plan: AiPlan;
  mods: PackModEntry[];
  resolution: ResolutionResult;
  skippedSlots: string[];
}

interface EditProposal {
  summary: string;
  addCandidates: PackModEntry[];
  removeSlugs: string[];
  performanceNote: string;
}

export const AIBuilderPage: React.FC = () => {
  const {
    preferences,
    aiDraftPrompt,
    setAiDraftPrompt,
    recall,
    modpacks,
    createModpack,
    replaceModpack,
    exportPackMrpack,
    setRoute,
    pushToast,
    openProjectDetail,
    selectedPack,
    aiTargetPackId,
    setAiTargetPackId,
  } = useWorkspace();

  const targetPack = modpacks.find((p) => p.id === aiTargetPackId) ?? null;

  const prompt =
    aiDraftPrompt ||
    (targetPack
      ? `Expand "${targetPack.name}" with new adventures and quality-of-life improvements while preserving existing pinned mods.`
      : 'Create a fantasy survival modpack with dragons, magic, dungeons, bosses and meaningful progression. My friend plays on Android with limited RAM.');
  const setPrompt = (val: string) => setAiDraftPrompt(val);
  const [recallMode, setRecallMode] = useState<'balanced' | 'discover-new' | 'prefer-familiar'>('balanced');
  const [preset, setPreset] = useState('Dragon adventure');
  const [mcVersion, setMcVersion] = useState(() => targetPack?.minecraftVersion ?? 'auto');
  const [loader, setLoader] = useState<'auto' | ModLoader>(() => targetPack?.loader ?? 'auto');
  const [deviceType, setDeviceType] = useState<string>(
    () => targetPack?.hardwareProfile.deviceType ?? 'android-launcher'
  );
  const [allocatedRamMB, setAllocatedRamMB] = useState(
    () => targetPack?.hardwareProfile.allocatedRamMB ?? 2048
  );
  const [desiredModCount, setDesiredModCount] = useState(14);
  const [multiplayer, setMultiplayer] = useState<boolean>(() =>
    targetPack ? targetPack.projectKind === 'multiplayer' : true
  );
  const [requiredModsText, setRequiredModsText] = useState('');
  const [excludedModsText, setExcludedModsText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [progressSteps, setProgressSteps] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedResult | null>(null);
  const [selectedGeneratedIds, setSelectedGeneratedIds] = useState<Set<string>>(new Set());
  const [mergeTargetId, setMergeTargetId] = useState<string>(() => targetPack?.id ?? selectedPack?.id ?? '');
  const [mergeModalOpen, setMergeModalOpen] = useState(false);

  const [editPrompt, setEditPrompt] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editProposal, setEditProposal] = useState<EditProposal | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  React.useEffect(() => {
    if (targetPack) {
      setMcVersion(targetPack.minecraftVersion);
      setLoader(targetPack.loader);
      setDeviceType(targetPack.hardwareProfile.deviceType);
      setAllocatedRamMB(targetPack.hardwareProfile.allocatedRamMB);
      setMergeTargetId(targetPack.id);
    }
  }, [targetPack?.id]);

  const appendStep = (step: string) => setProgressSteps((prev) => [...prev, step]);

  const handleGenerate = async () => {
    if (!preferences.aiEnabled) {
      setError('AI features are disabled in Settings. You can still build packs manually in Explore and Studio.');
      return;
    }
    if (!prompt.trim()) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGenerating(true);
    setError(null);
    setResult(null);
    setEditProposal(null);
    setProgressSteps(['Interpreting gameplay preferences & hardware constraints...']);

    try {
      const planRes = await fetch('/api/ai/plan-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: prompt.trim(),
          preset,
          minecraftVersion: mcVersion,
          loader,
          allocatedRamMB,
          deviceType,
          desiredModCount,
          multiplayer,
          requiredMods: requiredModsText.split(',').map((s) => s.trim()).filter(Boolean),
          excludedMods: excludedModsText.split(',').map((s) => s.trim()).filter(Boolean),
          serverProfile:
            multiplayer && selectedPack?.serverProfile
              ? {
                  providerId: selectedPack.serverProfile.providerId,
                  allocatedRamMB: selectedPack.serverProfile.allocatedRamMB,
                  storageLimitGB: selectedPack.serverProfile.storageLimitGB,
                  expectedPlayers: selectedPack.serverProfile.expectedPlayers,
                }
              : undefined,
        }),
      });
      const planData = await planRes.json();
      if (!planRes.ok) throw new Error(planData?.error || `AI planning failed (HTTP ${planRes.status})`);

      const plan = planData.plan as AiPlan;
      const targetMc = mcVersion === 'auto' ? plan.recommendedMinecraftVersion : mcVersion;
      const targetLoader: ModLoader = loader === 'auto' ? plan.recommendedLoader : loader;
      appendStep(
        `Plan ready: "${plan.packName}" targeting Minecraft ${targetMc} (${targetLoader}) with ${plan.searchSlots.length} catalog queries.`
      );

      const excludedLower = new Set(
        excludedModsText
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );

      const foundMap = new Map<string, PackModEntry>();
      const skippedSlots: string[] = [];

      // Query real Modrinth API for each slot (sequential small batches to respect rate limits)
      for (const slot of plan.searchSlots.slice(0, desiredModCount + 4)) {
        if (controller.signal.aborted) throw new Error('Generation cancelled.');
        if (foundMap.size >= desiredModCount) break;
        appendStep(`Searching Modrinth for "${slot.query}" (${slot.priority})...`);
        try {
          const searchRes = await searchModrinth({
            query: slot.query,
            projectType: 'mod',
            loader: targetLoader,
            mcVersion: targetMc,
            index: 'downloads',
            limit: 5,
            signal: controller.signal,
          });
          const candidate = searchRes.hits.find(
            (h) => !foundMap.has(h.id) && !excludedLower.has(h.slug.toLowerCase()) && !excludedLower.has(h.title.toLowerCase())
          );
          if (!candidate) {
            skippedSlots.push(slot.query);
            continue;
          }
          const versions = await getProjectVersions(candidate.id, {
            loaders: [targetLoader],
            gameVersions: [targetMc],
            signal: controller.signal,
          });
          const chosen = versions.find((v) => v.version_type === 'release') ?? versions[0];
          if (!chosen) {
            skippedSlots.push(slot.query);
            continue;
          }
          const file = chosen.files.find((f) => f.primary) ?? chosen.files[0];
          foundMap.set(candidate.id, {
            projectId: candidate.id,
            slug: candidate.slug,
            title: candidate.title,
            author: candidate.author,
            iconUrl: candidate.icon_url,
            projectType: candidate.project_type,
            categories: candidate.categories,
            provider: 'modrinth',
            versionId: chosen.id,
            versionNumber: chosen.version_number,
            versionType: chosen.version_type,
            fileName: file?.filename ?? `${candidate.slug}.jar`,
            fileSize: file?.size ?? 0,
            downloadUrl: file?.url ?? '',
            hashes: file?.hashes ?? {},
            clientSide: candidate.client_side,
            serverSide: candidate.server_side,
            enabled: true,
            pinned: false,
            installedAs: slot.priority === 'optimization' ? 'optimization' : 'user',
            requiredBy: [],
            dependencies: chosen.dependencies ?? [],
            compatibilityStatus: 'metadata-compatible',
            gameVersions: chosen.game_versions,
            loaders: chosen.loaders,
            datePublished: chosen.date_published,
            license: candidate.license,
          });
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') throw err;
          skippedSlots.push(slot.query);
        }
      }

      const candidates = Array.from(foundMap.values());
      if (candidates.length === 0) {
        throw new Error(
          `No verified Modrinth mods matched Minecraft ${targetMc} (${targetLoader}). Try changing the Minecraft version or loader.`
        );
      }

      appendStep(`Resolving recursive dependencies for ${candidates.length} verified mods...`);
      const resolution = await resolveModpack(
        {
          minecraftVersion: targetMc,
          loader: targetLoader,
          mods: candidates,
        },
        modrinthResolverProvider
      );

      appendStep(
        `Validated ${resolution.resolvedMods.length} total projects (${resolution.addedDependencies.length} auto-resolved dependencies, ${resolution.conflicts.filter((c) => c.severity === 'error').length} conflict(s)).`
      );

      setResult({
        plan: {
          ...plan,
          recommendedMinecraftVersion: targetMc,
          recommendedLoader: targetLoader,
        },
        mods: resolution.resolvedMods,
        resolution,
        skippedSlots,
      });
      setSelectedGeneratedIds(new Set(resolution.resolvedMods.map((m) => m.projectId)));
    } catch (err) {
      if (err instanceof Error && err.message === 'Generation cancelled.') {
        setError('Generation cancelled.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to generate modpack.');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleRequestEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result || !editPrompt.trim()) return;
    setEditLoading(true);
    setEditProposal(null);
    setError(null);
    try {
      const res = await fetch('/api/ai/edit-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: editPrompt.trim(),
          minecraftVersion: result.plan.recommendedMinecraftVersion,
          loader: result.plan.recommendedLoader,
          currentMods: result.mods.map((m) => ({
            projectId: m.projectId,
            slug: m.slug,
            title: m.title,
            categories: m.categories,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Edit proposal failed.');
      const editPlan = data.editPlan as {
        summary: string;
        addQueries: Array<{ query: string; reason: string }>;
        removeSlugs: string[];
        performanceNote: string;
      };

      const addCandidates: PackModEntry[] = [];
      for (const aq of editPlan.addQueries.slice(0, 6)) {
        const sr = await searchModrinth({
          query: aq.query,
          projectType: 'mod',
          loader: result.plan.recommendedLoader,
          mcVersion: result.plan.recommendedMinecraftVersion,
          index: 'downloads',
          limit: 3,
        });
        const hit = sr.hits.find(
          (h) => !result.mods.some((m) => m.projectId === h.id) && !addCandidates.some((c) => c.projectId === h.id)
        );
        if (!hit) continue;
        const vers = await getProjectVersions(hit.id, {
          loaders: [result.plan.recommendedLoader],
          gameVersions: [result.plan.recommendedMinecraftVersion],
        });
        const chosen = vers.find((v) => v.version_type === 'release') ?? vers[0];
        if (!chosen) continue;
        const file = chosen.files.find((f) => f.primary) ?? chosen.files[0];
        addCandidates.push({
          projectId: hit.id,
          slug: hit.slug,
          title: hit.title,
          author: hit.author,
          iconUrl: hit.icon_url,
          projectType: hit.project_type,
          categories: hit.categories,
          provider: 'modrinth',
          versionId: chosen.id,
          versionNumber: chosen.version_number,
          versionType: chosen.version_type,
          fileName: file?.filename ?? `${hit.slug}.jar`,
          fileSize: file?.size ?? 0,
          downloadUrl: file?.url ?? '',
          hashes: file?.hashes ?? {},
          clientSide: hit.client_side,
          serverSide: hit.server_side,
          enabled: true,
          pinned: false,
          installedAs: 'user',
          requiredBy: [],
          dependencies: chosen.dependencies ?? [],
          compatibilityStatus: 'metadata-compatible',
          gameVersions: chosen.game_versions,
          loaders: chosen.loaders,
        });
      }

      setEditProposal({
        summary: editPlan.summary,
        addCandidates,
        removeSlugs: editPlan.removeSlugs,
        performanceNote: editPlan.performanceNote,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate edit preview.');
    } finally {
      setEditLoading(false);
    }
  };

  const applyEditProposal = async () => {
    if (!result || !editProposal) return;
    const removeSet = new Set(editProposal.removeSlugs.map((s) => s.toLowerCase()));
    const kept = result.mods.filter(
      (m) => !removeSet.has(m.slug.toLowerCase()) && !removeSet.has(m.projectId.toLowerCase())
    );
    const merged = [...kept, ...editProposal.addCandidates];
    const resolution = await resolveModpack(
      {
        minecraftVersion: result.plan.recommendedMinecraftVersion,
        loader: result.plan.recommendedLoader,
        mods: merged,
      },
      modrinthResolverProvider
    );
    setResult({ ...result, mods: resolution.resolvedMods, resolution });
    setEditProposal(null);
    setEditPrompt('');
    pushToast('Changes applied & revalidated', 'success');
  };

  const selectedGeneratedMods = result
    ? result.mods.filter((m) => selectedGeneratedIds.has(m.projectId))
    : [];

  const handleSaveToStudio = () => {
    if (!result) return;
    const chosenMods = selectedGeneratedMods.length > 0 ? selectedGeneratedMods : result.mods;
    const progression: ProgressionStage[] = result.plan.progression.map((p) => ({
      ...p,
      relatedMods: chosenMods.slice(0, 4).map((m) => m.title),
    }));
    createModpack({
      name: result.plan.packName,
      description: result.plan.description,
      minecraftVersion: result.plan.recommendedMinecraftVersion,
      loader: result.plan.recommendedLoader,
      mods: chosenMods,
      progression,
      hardwareProfileId: deviceType as typeof preferences.defaultHardwareProfileId,
      allocatedRamMB,
    });
    setRoute('modpacks');
  };

  const handleSaveAsVariant = () => {
    if (!result) return;
    const base = modpacks.find((p) => p.id === (mergeTargetId || targetPack?.id));
    const chosenMods = selectedGeneratedMods.length > 0 ? selectedGeneratedMods : result.mods;
    const baseMods = base ? base.mods : [];
    const seen = new Set(baseMods.map((m) => m.projectId));
    const combined = [...baseMods, ...chosenMods.filter((m) => !seen.has(m.projectId))];
    createModpack({
      name: base ? `${base.name} (AI Variant)` : `${result.plan.packName} (Variant)`,
      description: base
        ? `Variant created from "${base.name}" with AI additions.`
        : result.plan.description,
      minecraftVersion: base?.minecraftVersion ?? result.plan.recommendedMinecraftVersion,
      loader: base?.loader ?? result.plan.recommendedLoader,
      mods: combined,
      hardwareProfileId: deviceType as typeof preferences.defaultHardwareProfileId,
      allocatedRamMB,
    });
    setRoute('modpacks');
  };

  const activeMergeTarget = modpacks.find((p) => p.id === (mergeTargetId || targetPack?.id)) ?? null;

  const totalBytes = result ? selectedGeneratedMods.reduce((sum, m) => sum + m.fileSize, 0) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">AI Builder & Editor</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Describe your ideal Minecraft experience or expand an existing project. Every suggested mod is retrieved and dependency-checked live from Modrinth.
        </p>
      </div>

      {targetPack && (
        <div className="p-3.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-semibold text-[var(--text)]">
              Editing existing project: {targetPack.name}
            </div>
            <div className="text-[var(--text-secondary)] mt-0.5">
              Inheriting MC {targetPack.minecraftVersion} · {targetPack.loader} · {targetPack.mods.length} mod(s) ({targetPack.mods.filter((m) => m.pinned).length} pinned)
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setAiTargetPackId(null)}>
            <X className="w-3.5 h-3.5" />
            Detach (new pack)
          </Button>
        </div>
      )}

      {!preferences.aiEnabled && (
        <ErrorBanner
          title="AI assistance is disabled"
          message="Ordinary mod search, pack creation, dependency resolution, and .mrpack exports still work without AI. Re-enable AI in Settings to use natural-language generation."
        />
      )}

      {/* Prompt & Config Surface */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Preset focus
          </label>
          <div className="flex flex-wrap gap-1.5">
            {AI_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  preset === p
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="ai-prompt" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            What kind of modpack do you want to play?
          </label>
          <textarea
            id="ai-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe gameplay themes, difficulty, multiplayer plans, and friend devices..."
            className="w-full px-3.5 py-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Minecraft</label>
            <VersionSelect
              value={mcVersion}
              includeAutoOption
              autoLabel="Automatic"
              onChange={(v) => setMcVersion(v)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Loader</label>
            <select
              value={loader}
              onChange={(e) => setLoader(e.target.value as 'auto' | ModLoader)}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="auto">Automatic</option>
              <option value="fabric">Fabric</option>
              <option value="neoforge">NeoForge</option>
              <option value="forge">Forge</option>
              <option value="quilt">Quilt</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Target device</label>
            <select
              value={deviceType}
              onChange={(e) => {
                setDeviceType(e.target.value);
                const found = HARDWARE_PRESETS.find((p) => p.deviceType === e.target.value);
                if (found) setAllocatedRamMB(found.allocatedRamMB);
              }}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              {HARDWARE_PRESETS.map((p) => (
                <option key={p.id} value={p.deviceType}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">RAM allocation (MB)</label>
            <input
              type="number"
              min={1024}
              max={32768}
              step={256}
              value={allocatedRamMB}
              onChange={(e) => setAllocatedRamMB(Number(e.target.value) || 2048)}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] tabular-nums"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
        >
          {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          Advanced preferences
        </button>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Desired mod count ({desiredModCount})
              </label>
              <input
                type="range"
                min={6}
                max={32}
                value={desiredModCount}
                onChange={(e) => setDesiredModCount(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Required mods (comma separated)
              </label>
              <input
                type="text"
                value={requiredModsText}
                onChange={(e) => setRequiredModsText(e.target.value)}
                placeholder="sodium, jade"
                className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Excluded mods (comma separated)
              </label>
              <input
                type="text"
                value={excludedModsText}
                onChange={(e) => setExcludedModsText(e.target.value)}
                placeholder="create, tech reborn"
                className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={multiplayer}
                onChange={(e) => setMultiplayer(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Optimize for cross-device multiplayer
            </label>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Recall preference ({Object.keys(recall).length} remembered mod(s))
              </label>
              <select
                value={recallMode}
                onChange={(e) => setRecallMode(e.target.value as typeof recallMode)}
                className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
              >
                <option value="balanced">Balanced mix of familiar & new mods</option>
                <option value="discover-new">Prioritize mods I haven&apos;t mastered yet</option>
                <option value="prefer-familiar">Prefer mods I already know well</option>
              </select>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-[var(--text-muted)]">
            Every selected mod is verified through Modrinth before presenting results.
          </span>
          <div className="flex items-center gap-2">
            {generating && (
              <Button variant="ghost" size="sm" onClick={() => abortRef.current?.abort()}>
                Cancel
              </Button>
            )}
            <Button
              variant="primary"
              loading={generating}
              disabled={!preferences.aiEnabled || !prompt.trim()}
              onClick={handleGenerate}
            >
              <Sparkles className="w-4 h-4" />
              Generate modpack
            </Button>
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={handleGenerate} />}

      {/* Live Progress Trace */}
      {generating && progressSteps.length > 0 && (
        <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
          {progressSteps.map((step, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              {i === progressSteps.length - 1 ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)] shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              )}
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}

      {/* Generated Pack Result */}
      {result && (
        <div className="space-y-6">
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-bold text-[var(--text)]">{result.plan.packName}</h2>
                  <CompatibilityText status={result.resolution.status} />
                </div>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{result.plan.description}</p>
                <div className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
                  Minecraft {result.plan.recommendedMinecraftVersion} · {result.plan.recommendedLoader} ·{' '}
                  {result.mods.length} projects ({result.resolution.addedDependencies.length} resolved deps) ·{' '}
                  {formatBytes(totalBytes)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button variant="primary" size="sm" onClick={handleSaveToStudio}>
                  <Save className="w-3.5 h-3.5" />
                  Create new ({selectedGeneratedMods.length})
                </Button>
                {modpacks.length > 0 && (
                  <>
                    <select
                      value={mergeTargetId || activeMergeTarget?.id || ''}
                      onChange={(e) => setMergeTargetId(e.target.value)}
                      aria-label="Target modpack for merge"
                      className="h-8 px-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                    >
                      {modpacks.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.minecraftVersion} · {p.loader})
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!activeMergeTarget || selectedGeneratedMods.length === 0}
                      onClick={() => setMergeModalOpen(true)}
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      Merge into pack
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleSaveAsVariant}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Save as variant
                    </Button>
                  </>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    exportPackMrpack({
                      id: 'preview',
                      name: result.plan.packName,
                      description: result.plan.description,
                      minecraftVersion: result.plan.recommendedMinecraftVersion,
                      loader: result.plan.recommendedLoader,
                      tags: [],
                      archived: false,
                      favorite: false,
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                      hardwareProfile: { ...HARDWARE_PRESETS[1], allocatedRamMB },
                      mods: selectedGeneratedMods.length > 0 ? selectedGeneratedMods : result.mods,
                      snapshots: [],
                      validationStatus: result.resolution.status,
                    })
                  }
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .mrpack
                </Button>
              </div>
            </div>
            {mergeModalOpen && activeMergeTarget && (
              <MergePackModal
                open={mergeModalOpen}
                targetPack={activeMergeTarget}
                incomingMods={selectedGeneratedMods.length > 0 ? selectedGeneratedMods : result.mods}
                sourceLabel={`AI: ${result.plan.packName}`}
                onClose={() => setMergeModalOpen(false)}
                onApply={(mergedPack, addedCount) => {
                  replaceModpack(
                    mergedPack,
                    `Merged AI pack "${result.plan.packName}"`,
                    `+${addedCount} mod(s) into "${activeMergeTarget.name}"`
                  );
                  pushToast(`Merged ${addedCount} mod(s) into ${activeMergeTarget.name}`, 'success', 'Pre-merge snapshot created.');
                  setRoute('modpacks');
                }}
              />
            )}

            <div className="p-3.5 rounded-md bg-[var(--bg)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-1">
              <div className="font-medium text-[var(--text)]">Version & loader rationale</div>
              <p>{result.plan.selectionRationale}</p>
              {result.plan.hardwareNotes.map((note, idx) => (
                <p key={idx} className="text-[var(--text-muted)]">· {note}</p>
              ))}
            </div>

            {result.resolution.conflicts.length > 0 && (
              <div className="p-3.5 rounded-md border border-[var(--warning)]/40 bg-[var(--warning-soft)] space-y-1">
                <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)]" />
                  Compatibility notes ({result.resolution.conflicts.length})
                </div>
                {result.resolution.conflicts.map((c) => (
                  <p key={c.id} className="text-xs text-[var(--text-secondary)]">
                    <strong>{c.title}:</strong> {c.message}
                  </p>
                ))}
              </div>
            )}

            {/* Verified Mod List with individual import selection */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  Verified projects ({selectedGeneratedIds.size}/{result.mods.length} selected)
                </h3>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedGeneratedIds(new Set(result.mods.map((m) => m.projectId)))}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGeneratedIds(new Set())}
                    className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {result.mods.map((mod) => {
                  const checked = selectedGeneratedIds.has(mod.projectId);
                  return (
                    <div
                      key={mod.projectId}
                      className={`flex items-center gap-3 p-2.5 rounded-md border ${
                        checked
                          ? 'border-[var(--accent)]/40 bg-[var(--bg)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg)]/50 opacity-65'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedGeneratedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(mod.projectId)) next.delete(mod.projectId);
                            else next.add(mod.projectId);
                            return next;
                          })
                        }
                        aria-label={`Select ${mod.title}`}
                        className="accent-[var(--accent)] shrink-0"
                      />
                      <ModIcon src={mod.iconUrl} alt={mod.title} size="sm" />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => openProjectDetail(mod.projectId)}
                          className="text-sm font-medium text-[var(--text)] hover:text-[var(--accent)] truncate block cursor-pointer"
                        >
                          {mod.title}
                        </button>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                          {mod.versionNumber} · {mod.installedAs} · {formatBytes(mod.fileSize)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setResult((prev) =>
                            prev ? { ...prev, mods: prev.mods.filter((m) => m.projectId !== mod.projectId) } : null
                          );
                          setSelectedGeneratedIds((prev) => {
                            const next = new Set(prev);
                            next.delete(mod.projectId);
                            return next;
                          });
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--error)] p-1 cursor-pointer"
                        aria-label={`Remove ${mod.title}`}
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {result.skippedSlots.length > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                Skipped queries with no exact {result.plan.recommendedMinecraftVersion} ({result.plan.recommendedLoader}) match:{' '}
                {result.skippedSlots.join(', ')}.
              </p>
            )}
          </section>

          {/* Conversational Pack Editing */}
          <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text)]">Refine pack conversationally</h3>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Add adventure dungeons and bosses without removing current mods',
                  'Add magic and tech mods with compatible libraries',
                  'Add optimization and survival improvements for lower RAM',
                  'Add new dimensions while keeping core mods intact',
                  'Add multiplayer quality-of-life and voice chat support',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setEditPrompt(chip)}
                    className="px-2.5 py-1 text-[11px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50 hover:text-[var(--text)] cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
            <form onSubmit={handleRequestEdit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                placeholder='e.g. "Add more bosses", "Make the pack lighter", "Add quality-of-life mods"'
                className="flex-1 h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
              />
              <Button type="submit" variant="secondary" size="sm" loading={editLoading} disabled={!editPrompt.trim()}>
                <Send className="w-3.5 h-3.5" />
                Preview change
              </Button>
            </form>

            {editProposal && (
              <div className="p-4 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] space-y-3">
                <p className="text-sm font-medium text-[var(--text)]">{editProposal.summary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="font-medium text-[var(--accent)] mb-1">
                      Adding ({editProposal.addCandidates.length})
                    </div>
                    {editProposal.addCandidates.length === 0 ? (
                      <span className="text-[var(--text-muted)]">None</span>
                    ) : (
                      editProposal.addCandidates.map((m) => (
                        <div key={m.projectId} className="text-[var(--text-secondary)]">
                          + {m.title} ({m.versionNumber})
                        </div>
                      ))
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-[var(--error)] mb-1">
                      Removing ({editProposal.removeSlugs.length})
                    </div>
                    {editProposal.removeSlugs.length === 0 ? (
                      <span className="text-[var(--text-muted)]">None</span>
                    ) : (
                      editProposal.removeSlugs.map((s) => (
                        <div key={s} className="text-[var(--text-secondary)]">
                          − {s}
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <p className="text-xs text-[var(--text-muted)]">{editProposal.performanceNote}</p>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditProposal(null)}>
                    Discard
                  </Button>
                  <Button size="sm" variant="primary" onClick={applyEditProposal}>
                    Apply & revalidate
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* Progression Objectives */}
          {result.plan.progression.length > 0 && (
            <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
              <h3 className="text-base font-semibold text-[var(--text)]">Progression outline</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.plan.progression.map((stage) => (
                  <div
                    key={stage.stage}
                    className="p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] space-y-2"
                  >
                    <div className="text-xs font-medium text-[var(--accent)]">{stage.stage}</div>
                    <div className="text-sm font-semibold text-[var(--text)]">{stage.title}</div>
                    <p className="text-xs text-[var(--text-secondary)]">{stage.summary}</p>
                    <ul className="space-y-1 text-xs text-[var(--text-secondary)] list-disc pl-4">
                      {stage.objectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
