import React, { useMemo, useState } from 'react';
import {
  X,
  User,
  Users,
  Download,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  Server,
  FileCode2,
  Package,
  Copy,
  Check,
  Info,
  Wrench,
  RefreshCw,
  Play,
  Share2,
} from 'lucide-react';
import {
  HOSTING_PROVIDERS,
  MCSRVR_IDENTIFICATION_NOTE,
  buildModxConnectDeepLink,
  createDefaultServerProfile,
  encodeMultiplayerJoinCode,
  evaluateHostingCompatibility,
  evaluateMobileCompatibility,
  exportAternosChecklistMarkdown,
  exportCurseForgeZipBlob,
  exportDedicatedServerPackageBlob,
  exportManualInstallZipBlob,
  exportModxProjectManifest,
  getAdaptersForPlatform,
  getLauncherAdapter,
  getRequiredJavaMajorVersion,
  splitPackForMultiplayer,
  type ConnectAction,
  type HostingProviderId,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { triggerBlobDownload } from '../lib/format.ts';
import {
  detectRuntimeMode,
  detectTargetPlatform,
  loadPreferredLauncherId,
  savePreferredLauncherId,
} from '../lib/runtime.ts';
import { playSound } from '../lib/sound.ts';
import { Button } from './UI.tsx';
import { ManualInstallWizard } from './ManualInstallWizard.tsx';

type Mode = 'choose' | 'solo' | 'friends' | 'guide';

export const PlayExportModal: React.FC = () => {
  const {
    playExportPackId,
    closePlayExportModal,
    modpacks,
    selectedPack,
    exportPackMrpack,
    recordDownload,
    pushToast,
    updateModpack,
  } = useWorkspace();

  const [mode, setMode] = useState<Mode>('choose');
  const [selectedHostId, setSelectedHostId] = useState<HostingProviderId>(
    selectedPack?.serverProfile?.providerId ?? 'falix'
  );
  const [expectedPlayers, setExpectedPlayers] = useState<number>(
    selectedPack?.serverProfile?.expectedPlayers ?? 4
  );
  const [customRamMB, setCustomRamMB] = useState<number>(
    selectedPack?.serverProfile?.allocatedRamMB ?? 3072
  );
  const [customDiskGB, setCustomDiskGB] = useState<number>(
    selectedPack?.serverProfile?.storageLimitGB ?? 10
  );
  const [lastExportGuide, setLastExportGuide] = useState<{
    title: string;
    steps: string[];
    warnings?: string[];
  } | null>(null);
  const [copiedConnectNote, setCopiedConnectNote] = useState(false);
  const [connectAttempt, setConnectAttempt] = useState<{ action: ConnectAction; uri: string } | null>(null);
  const [serverAddrInput, setServerAddrInput] = useState(selectedPack?.serverProfile?.serverAddress ?? '');
  const [copiedJoinCode, setCopiedJoinCode] = useState(false);
  const [platform] = useState(() => detectTargetPlatform());
  const [runtimeMode] = useState(() => detectRuntimeMode());
  const [preferredLauncherId, setPreferredLauncherId] = useState(() => loadPreferredLauncherId(platform));
  const platformAdapters = useMemo(() => getAdaptersForPlatform(platform), [platform]);
  const selectedAdapter = useMemo(
    () => getLauncherAdapter(preferredLauncherId) ?? platformAdapters[0],
    [preferredLauncherId, platformAdapters]
  );

  const pack = useMemo(() => {
    if (!playExportPackId) return null;
    if (playExportPackId === '__selected__') return selectedPack;
    return modpacks.find((p) => p.id === playExportPackId) ?? selectedPack;
  }, [modpacks, playExportPackId, selectedPack]);

  const split = useMemo(() => {
    if (!pack) return null;
    return splitPackForMultiplayer(pack, []);
  }, [pack]);

  const activeProfile = useMemo(() => {
    if (!pack) return null;
    const base = createDefaultServerProfile(selectedHostId, pack.minecraftVersion, pack.loader);
    return {
      ...base,
      allocatedRamMB: customRamMB,
      storageLimitGB: customDiskGB,
      expectedPlayers,
      isPublishedDefault: base.allocatedRamMB === customRamMB && base.storageLimitGB === customDiskGB,
    };
  }, [pack, selectedHostId, customRamMB, customDiskGB, expectedPlayers]);

  const hostReport = useMemo(() => {
    if (!pack || !activeProfile) return null;
    return evaluateHostingCompatibility(pack, activeProfile);
  }, [pack, activeProfile]);

  if (!playExportPackId || !pack) return null;

  const handleClose = () => {
    setMode('choose');
    setLastExportGuide(null);
    setConnectAttempt(null);
    closePlayExportModal();
  };

  const requiredJava = getRequiredJavaMajorVersion(pack.minecraftVersion);

  const handleLaunchConnect = (action: ConnectAction) => {
    try {
      const uri = buildModxConnectDeepLink({
        action,
        projectId: pack.id,
        name: pack.name,
        minecraftVersion: pack.minecraftVersion,
        loader: pack.loader,
        loaderVersion: pack.loaderVersion,
        serverAddress: serverAddrInput || pack.serverProfile?.serverAddress,
      });
      setConnectAttempt({ action, uri });
      playSound('tap');
      // Attempt OS protocol handoff honestly; browsers cannot confirm if the app is installed.
      const link = document.createElement('a');
      link.href = uri;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setLastExportGuide({
        title: `Attempted MODX Connect handoff (${action} → ${selectedAdapter?.name ?? 'Preferred launcher'})`,
        steps: [
          runtimeMode === 'web'
            ? 'Your browser cannot confirm whether MODX Connect is installed on this device.'
            : 'Processing request directly inside the MODX native app.',
          `If MODX Connect opened, it will use ${selectedAdapter?.name ?? 'your preferred launcher'} (never defaulting to an unavailable launcher).`,
          platform === 'android'
            ? 'On Android, if the app is not installed yet, download the APK from Downloads or import the .mrpack directly into MJ Launcher.'
            : 'If nothing opened, download the Windows installer from Downloads or use the optional manual exports below.',
        ],
      });
    } catch (err) {
      pushToast('Could not build Connect link', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const joinCode = encodeMultiplayerJoinCode({
    packName: pack.name,
    projectId: pack.id,
    minecraftVersion: pack.minecraftVersion,
    loader: pack.loader,
    loaderVersion: pack.loaderVersion,
    serverAddress: serverAddrInput || pack.serverProfile?.serverAddress,
    modCount: pack.mods.filter((m) => m.enabled).length,
  });

  const applyHostDefaults = (id: HostingProviderId) => {
    setSelectedHostId(id);
    const def = createDefaultServerProfile(id, pack.minecraftVersion, pack.loader);
    setCustomRamMB(def.allocatedRamMB);
    setCustomDiskGB(def.storageLimitGB);
    setExpectedPlayers(def.expectedPlayers);
    setLastExportGuide(null);
  };

  const saveHostProfileToPack = () => {
    if (!activeProfile) return;
    updateModpack(pack.id, (p) => ({
      ...p,
      projectKind: 'multiplayer',
      serverProfile: activeProfile,
    }));
    pushToast(`Saved ${hostReport?.provider.name ?? selectedHostId} profile to pack`, 'success');
  };

  const handleDownloadJson = (content: string, fileName: string, mime: string, format: string) => {
    const blob = new Blob([content], { type: mime });
    triggerBlobDownload(blob, fileName);
    recordDownload({
      packId: pack.id,
      packName: pack.name,
      fileName,
      format,
      sizeBytes: blob.size,
      status: 'completed',
    });
    playSound('downloadComplete');
  };

  const handleSoloMrpack = async () => {
    await exportPackMrpack(pack, 'full');
    setLastExportGuide({
      title: `How to play in ${selectedAdapter?.name ?? 'your launcher'}`,
      steps: [
        'For Prism Launcher, Modrinth App, ATLauncher, or Android MJ Launcher: import the downloaded .mrpack directly.',
        'For SKlauncher: use MODX Connect to register an isolated Game Directory in launcher_profiles.json safely.',
        'Existing worlds remain untouched inside their isolated folders.',
      ],
    });
  };

  const handleCurseForgeZip = async () => {
    const res = await exportCurseForgeZipBlob(pack);
    triggerBlobDownload(res.blob, res.fileName);
    recordDownload({
      packId: pack.id,
      packName: pack.name,
      fileName: res.fileName,
      format: 'CurseForge-compat ZIP',
      sizeBytes: res.blob.size,
      status: 'completed',
    });
    playSound('downloadComplete');
    pushToast(`Exported ${res.fileName}`, 'success');
    setLastExportGuide({
      title: 'CurseForge-compatible package exported',
      steps: [
        'Contains manifest.json, modlist.html, and overrides/modx.lock.json.',
        'No mod JAR binaries are redistributed inside this archive.',
        'Note: Modrinth-origin projects may need manual mapping inside CurseForge App.',
      ],
    });
  };

  const handleConnectManifest = () => {
    const res = exportModxProjectManifest(pack, mode === 'friends' ? 'client' : 'singleplayer');
    handleDownloadJson(res.json, res.fileName, 'application/json', '.modx.json (Connect)');
    pushToast(`Exported ${res.fileName}`, 'success', 'Open it inside MODX Connect when installed.');
    setLastExportGuide({
      title: 'Open in MODX Connect (Windows & Android)',
      steps: [
        'Download the .modx.json manifest (done).',
        `Open MODX Connect, select ${selectedAdapter?.name ?? 'your installed launcher'}, and import this file.`,
        'MODX Connect validates hashes, caches files across packs, and preserves existing worlds.',
      ],
      warnings: res.warnings.length > 0 ? res.warnings.slice(0, 4) : undefined,
    });
  };

  const handleManualZip = async () => {
    const res = await exportManualInstallZipBlob(pack);
    triggerBlobDownload(res.blob, res.fileName);
    recordDownload({
      packId: pack.id,
      packName: pack.name,
      fileName: res.fileName,
      format: 'Manual install ZIP',
      sizeBytes: res.blob.size,
      status: 'completed',
    });
    playSound('downloadComplete');
    pushToast(`Exported ${res.fileName}`, 'success');
    setLastExportGuide({
      title: `Manual installation package ready (${res.exportKind === 'documentation-only' ? 'Documentation-only' : 'Requires manual downloads'})`,
      steps: [
        'Extract the ZIP and open README-FIRST.md first, then INSTALL_GUIDE.md.',
        `Create a fresh ${pack.loader} instance for Minecraft ${pack.minecraftVersion}.`,
        'Download each listed mod from its official page into the matching folder (or follow the interactive Installation Guide below).',
      ],
    });
  };

  const handleFriendsClientMrpack = async () => {
    const clientMods = split ? [...split.sharedRequired, ...split.clientOnlyOptional] : undefined;
    await exportPackMrpack(pack, 'client', clientMods);
    setLastExportGuide({
      title: 'Share this Client .mrpack with your friends',
      steps: [
        'Send the exported -client.mrpack file (or join code) to everyone joining your server.',
        'Friends import it via MODX Connect, MJ Launcher (Android), Modrinth App, or Prism Launcher.',
        'Shared gameplay mods match the server; optional visual packs stay client-side.',
      ],
    });
  };

  const handleFriendsServerExport = async () => {
    if (!hostReport || !split) return;
    const provider = hostReport.provider;

    if (provider.exportStrategy === 'catalog-checklist') {
      const checklist = exportAternosChecklistMarkdown(pack);
      handleDownloadJson(checklist.markdown, checklist.fileName, 'text/markdown', 'Aternos checklist');
      pushToast(`Exported ${checklist.fileName}`, 'success');
      setLastExportGuide({
        title: `${provider.name} — Exact-Version Manual Checklist`,
        steps: provider.installationSummary,
        warnings: provider.warnings,
      });
      return;
    }

    if (provider.exportStrategy === 'mrpack-import') {
      const serverMods = [...split.sharedRequired, ...split.serverOnly];
      await exportPackMrpack(pack, 'server', serverMods);
      setLastExportGuide({
        title: `${provider.name} — Server .mrpack Import Steps`,
        steps: provider.installationSummary,
        warnings: provider.warnings,
      });
      return;
    }

    const pkg = await exportDedicatedServerPackageBlob(pack, provider.name, provider.installationSummary);
    triggerBlobDownload(pkg.blob, pkg.fileName);
    recordDownload({
      packId: pack.id,
      packName: pack.name,
      fileName: pkg.fileName,
      format: `Server package (${provider.id})`,
      sizeBytes: pkg.blob.size,
      status: 'completed',
    });
    playSound('downloadComplete');
    pushToast(`Exported ${pkg.fileName}`, 'success');
    setLastExportGuide({
      title: `${provider.name} — Server Setup Guide`,
      steps: provider.installationSummary,
      warnings: provider.warnings,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="play-export-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl animate-[modx-modal-in_160ms_ease-out]">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface)]/95 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode !== 'choose' && (
              <button
                type="button"
                onClick={() => {
                  setMode('choose');
                  setLastExportGuide(null);
                }}
                aria-label="Back to play mode selection"
                className="h-8 w-8 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 id="play-export-title" className="text-base font-semibold text-[var(--text)] truncate">
                Play & Export — {pack.name}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Minecraft {pack.minecraftVersion} · {pack.loader} · {pack.mods.filter((m) => m.enabled).length} enabled mods
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="h-8 w-8 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Step 1: Clean 3-Choice First Screen */}
          {mode === 'choose' && (
            <div className="space-y-4">
              {pack.mods.filter((m) => m.enabled).length === 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                  <span>
                    This pack currently has <strong className="text-[var(--text)]">0 enabled mods</strong>. You can still export a valid loader-only/vanilla manifest or follow the manual setup guide.
                  </span>
                </div>
              )}
              <p className="text-sm text-[var(--text-secondary)]">
                How do you want to play this project? Choose below to see only the exports and instructions you need.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    playSound('tap');
                    setMode('solo');
                  }}
                  className="group p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/30 text-left transition-all cursor-pointer"
                >
                  <div className="h-9 w-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="text-sm font-semibold text-[var(--text)]">Play Solo</div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    Connect handoff, .mrpack import, CurseForge ZIP, or Manual Install ZIP.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('tap');
                    setMode('friends');
                  }}
                  className="group p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[#A56AEF] hover:bg-[#A56AEF]/10 text-left transition-all cursor-pointer"
                >
                  <div className="h-9 w-9 rounded-lg bg-[#A56AEF]/15 text-[#C69AF9] flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="text-sm font-semibold text-[var(--text)]">Play With Friends</div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    Join a server, build a server package, check host limits, or share a join code.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('tap');
                    setMode('guide');
                  }}
                  className="group p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)]/60 hover:bg-[var(--elevated)] text-left transition-all cursor-pointer"
                >
                  <div className="h-9 w-9 rounded-lg bg-[var(--elevated)] text-[var(--text)] flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                    <Wrench className="w-4 h-4" />
                  </div>
                  <div className="text-sm font-semibold text-[var(--text)]">Installation Guide</div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    Step-by-step Windows (SKlauncher, Prism) & Android (Pojav, MJ) wizard.
                  </p>
                </button>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <span>
                  MODX never redistributes third-party JAR files or bypasses Minecraft ownership. Exports reference official authorized download sources.
                </span>
              </div>
            </div>
          )}

          {/* Interactive Manual Installation Wizard */}
          {mode === 'guide' && (
            <ManualInstallWizard pack={pack} />
          )}

          {/* Play Solo Exports */}
          {mode === 'solo' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/25 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                      <Play className="w-4 h-4 text-[var(--accent)]" />
                      MODX Connect ({platform === 'android' ? 'Android APK' : 'Windows'} Handoff)
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      One-click <code className="font-mono">modx://</code> handoff respecting your chosen launcher. Java {requiredJava}+ recommended.
                    </p>
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
                    v0.1.0 · {platform === 'android' ? 'Android' : 'Windows'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="text-[11px] text-[var(--text-muted)] shrink-0">Preferred launcher:</label>
                  <select
                    value={selectedAdapter?.id ?? preferredLauncherId}
                    onChange={(e) => {
                      setPreferredLauncherId(e.target.value);
                      savePreferredLauncherId(e.target.value);
                    }}
                    className="h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] flex-1"
                  >
                    {platformAdapters.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.capability.supportLevel})
                      </option>
                    ))}
                  </select>
                </div>
                {platform === 'android' && (() => {
                  const mob = evaluateMobileCompatibility(pack);
                  return mob.warnings.length > 0 ? (
                    <div className="rounded-lg border border-[var(--warning)]/35 bg-[var(--warning-soft)] px-3 py-2 text-[11px] text-[var(--text-secondary)] space-y-0.5">
                      <div className="font-semibold text-[var(--text)]">
                        Mobile check (recommended RAM: {mob.recommendedRamMB} MB)
                      </div>
                      {mob.warnings.slice(0, 2).map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                    </div>
                  ) : null;
                })()}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" size="sm" onClick={() => handleLaunchConnect('play-solo')}>
                    <Play className="w-3.5 h-3.5" />
                    Play with {selectedAdapter?.name ?? 'Connect'}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleLaunchConnect('install')}>
                    <Download className="w-3.5 h-3.5" />
                    Install
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleLaunchConnect('update')}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Update
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleLaunchConnect('repair')}>
                    <Wrench className="w-3.5 h-3.5" />
                    Repair
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleLaunchConnect('open-instance')}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Instance
                  </Button>
                </div>
                {connectAttempt && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Handoff attempted for <span className="font-mono">{connectAttempt.action}</span>. Not installed? Use <strong className="text-[var(--text)]">Advanced / Manual exports</strong> below.
                  </p>
                )}
              </div>

              <div className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider pt-1">
                Optional / Manual exports
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg)] flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <Package className="w-4 h-4 text-[var(--accent)]" />
                    .mrpack (Recommended)
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] flex-1">
                    Best for MJ Launcher (Android), Modrinth App, ATLauncher, and Prism Launcher. Downloads verified files with SHA hashes.
                  </p>
                  <Button variant="primary" size="sm" onClick={handleSoloMrpack}>
                    <Download className="w-3.5 h-3.5" />
                    Export .mrpack
                  </Button>
                </div>

                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <FileCode2 className="w-4 h-4 text-[#C69AF9]" />
                    .modx.json (MODX Connect)
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] flex-1">
                    Versioned handoff manifest for MODX Connect (Windows &amp; Android). Works with SKlauncher, Prism, MJ Launcher, and PojavLauncher.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" className="flex-1" onClick={handleConnectManifest}>
                      <Download className="w-3.5 h-3.5" />
                      Export .modx.json
                    </Button>
                    <button
                      type="button"
                      title="Copy fallback instructions"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          'MODX Connect (Windows NSIS/MSI & Android APK) lives in /apps/modx-connect and supports SKlauncher, Prism Launcher, Modrinth App, MJ Launcher, and PojavLauncher.'
                        );
                        setCopiedConnectNote(true);
                        setTimeout(() => setCopiedConnectNote(false), 1800);
                      }}
                      className="h-8 px-2.5 rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                    >
                      {copiedConnectNote ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex flex-col gap-2">
                  <div className="text-sm font-semibold text-[var(--text)]">CurseForge-compatible ZIP</div>
                  <p className="text-xs text-[var(--text-secondary)] flex-1">
                    Includes manifest.json, modlist.html, and overrides metadata. Cross-provider mapping may be needed.
                  </p>
                  <Button variant="secondary" size="sm" onClick={handleCurseForgeZip}>
                    <Download className="w-3.5 h-3.5" />
                    Export CurseForge ZIP
                  </Button>
                </div>

                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex flex-col gap-2">
                  <div className="text-sm font-semibold text-[var(--text)]">Manual Install ZIP</div>
                  <p className="text-xs text-[var(--text-secondary)] flex-1">
                    Includes <code className="font-mono">README-FIRST.md</code>, checklist, official download links, and folder rules. Documentation + manifest (no JAR binaries).
                  </p>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" className="flex-1" onClick={handleManualZip}>
                      <Download className="w-3.5 h-3.5" />
                      Export ZIP
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setMode('guide')}>
                      Guide
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Play With Friends Exports */}
          {mode === 'friends' && hostReport && split && (
            <div className="space-y-4">
              {/* Host selector */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Select your server host
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {HOSTING_PROVIDERS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => applyHostDefaults(h.id)}
                      className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selectedHostId === h.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:border-[var(--border)]'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{h.name.replace(' (Generic)', '')}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {h.customModpackUpload === 'unsupported'
                          ? 'Catalog checklist'
                          : h.maxModpackUploadMB
                          ? `≤ ${h.maxModpackUploadMB} MB import`
                          : 'Custom upload'}
                      </div>
                    </button>
                  ))}
                </div>
                <p className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{MCSRVR_IDENTIFICATION_NOTE}</span>
                </p>
              </div>

              {/* Manual server limits */}
              <div className="grid grid-cols-3 gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">RAM (MB)</label>
                  <input
                    type="number"
                    min={512}
                    max={65536}
                    step={256}
                    value={customRamMB}
                    onChange={(e) => setCustomRamMB(Number(e.target.value) || 2048)}
                    className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Disk (GB)</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={customDiskGB}
                    onChange={(e) => setCustomDiskGB(Number(e.target.value) || 4)}
                    className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Players</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={expectedPlayers}
                    onChange={(e) => setExpectedPlayers(Number(e.target.value) || 2)}
                    className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] tabular-nums"
                  />
                </div>
              </div>

              {/* Auto-Split Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
                  <div className="text-lg font-semibold text-[var(--text)] tabular-nums">{split.sharedRequired.length}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Shared gameplay</div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
                  <div className="text-lg font-semibold text-[var(--text)] tabular-nums">{split.serverOnly.length}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Server-only</div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
                  <div className="text-lg font-semibold text-[var(--text)] tabular-nums">{split.clientOnlyOptional.length}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Client / Visuals</div>
                </div>
                <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)]">
                  <div className={`text-lg font-semibold tabular-nums ${split.uncertainEnvMods.length > 0 ? 'text-[var(--warning)]' : 'text-[var(--accent)]'}`}>
                    {split.uncertainEnvMods.length}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Uncertain env</div>
                </div>
              </div>

              {/* Honest Compatibility Estimate */}
              <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {hostReport.provider.name} Compatibility (Estimate)
                  </span>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                      hostReport.status === 'good'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : hostReport.status === 'caution'
                        ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                        : 'bg-[var(--error)]/15 text-[var(--error)]'
                    }`}
                  >
                    {hostReport.status === 'good' ? 'Good fit' : hostReport.status === 'caution' ? 'Review notes' : 'Constrained'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {hostReport.findings.map((f, i) => (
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
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
                  <span>Verified from official docs ({hostReport.provider.lastVerified})</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={saveHostProfileToPack}
                      className="text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Save host profile to pack
                    </button>
                    <a
                      href={hostReport.provider.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[var(--text)]"
                    >
                      Official docs <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Multiplayer Join Code & MODX Connect Handoff (Zero Credentials) */}
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Shareable Join Code & Connect Handoff
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    No passwords or API keys included
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={serverAddrInput}
                    onChange={(e) => setServerAddrInput(e.target.value)}
                    placeholder="Optional server host:port (e.g. play.example.net)"
                    className="flex-1 h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] font-mono"
                  />
                  <Button variant="primary" size="sm" onClick={() => handleLaunchConnect('play-friends')}>
                    <Play className="w-3.5 h-3.5" />
                    Launch in Connect
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={joinCode}
                    aria-label="Shareable multiplayer join code"
                    className="flex-1 h-8 px-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface)] text-[11px] text-[var(--text-secondary)] font-mono"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(joinCode);
                      setCopiedJoinCode(true);
                      pushToast('Copied multiplayer join code', 'success');
                      setTimeout(() => setCopiedJoinCode(false), 1800);
                    }}
                  >
                    {copiedJoinCode ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedJoinCode ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>

              {/* Matching Export Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Button variant="primary" size="sm" onClick={handleFriendsServerExport}>
                  <Download className="w-3.5 h-3.5" />
                  {hostReport.provider.exportStrategy === 'catalog-checklist'
                    ? 'Export Aternos Checklist (.md)'
                    : hostReport.provider.exportStrategy === 'mrpack-import'
                    ? 'Export Server .mrpack'
                    : 'Export Server Setup ZIP'}
                </Button>
                <Button variant="secondary" size="sm" onClick={handleFriendsClientMrpack}>
                  <Download className="w-3.5 h-3.5" />
                  Export Matching Client .mrpack
                </Button>
              </div>
            </div>
          )}

          {/* Post-Export Tailored Guide */}
          {lastExportGuide && (
            <div className="p-4 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/25 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {lastExportGuide.title}
              </div>
              <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--text-secondary)]">
                {lastExportGuide.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              {lastExportGuide.warnings && lastExportGuide.warnings.length > 0 && (
                <div className="pt-1.5 border-t border-[var(--border-subtle)] space-y-1">
                  {lastExportGuide.warnings.map((w, i) => (
                    <p key={i} className="text-[11px] text-[var(--warning)] flex items-start gap-1.5">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
