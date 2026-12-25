import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import {
  FolderOpen,
  FileCode2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  XCircle,
  RotateCcw,
  Crown,
  Play,
  Library,
  Stethoscope,
  Cpu,
  Settings,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Trash2,
  Wrench,
  Link2,
  HardDrive,
} from 'lucide-react';
import { ConnectMascot, type MascotMood } from './ConnectMascot';
import type {
  CacheStats,
  ConnectPreferences,
  DetectedJava,
  DetectedLauncher,
  DoctorReport,
  InstalledGameRecord,
  InstallSummary,
  ProgressPayload,
  RepairSummary,
  ValidatedDeepLink,
  ValidatedManifest,
} from './types';

type NavTab = 'install' | 'library' | 'doctor' | 'launchers' | 'settings';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatEpoch(epoch: number | null): string {
  if (!epoch) return 'Never';
  return new Date(epoch * 1000).toLocaleDateString();
}

function playBeep(enabled: boolean, kind: 'ok' | 'warn') {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'ok' ? 580 : 280;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // ignore audio block
  }
}

const DEFAULT_PREFS: ConnectPreferences = {
  onboarding_completed: true,
  preferred_launcher_id: 'prism',
  preferred_instances_dir: '',
  max_concurrency: 3,
  theme: 'dark',
  sound_enabled: true,
};

export default function App() {
  const [tab, setTab] = useState<NavTab>('install');
  const [launchers, setLaunchers] = useState<DetectedLauncher[]>([]);
  const [javaList, setJavaList] = useState<DetectedJava[]>([]);
  const [prefs, setPrefs] = useState<ConnectPreferences>(DEFAULT_PREFS);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingApproved, setOnboardingApproved] = useState(false);

  const [targetDir, setTargetDir] = useState('');
  const [manifestPath, setManifestPath] = useState('');
  const [manifest, setManifest] = useState<ValidatedManifest | null>(null);
  const [deepLinkInput, setDeepLinkInput] = useState('');
  const [activeDeepLink, setActiveDeepLink] = useState<ValidatedDeepLink | null>(null);
  const [serverAddress, setServerAddress] = useState('');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<ProgressPayload | null>(null);
  const [summary, setSummary] = useState<InstallSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [library, setLibrary] = useState<InstalledGameRecord[]>([]);
  const [uninstallTarget, setUninstallTarget] = useState<InstalledGameRecord | null>(null);
  const [deleteSavesChecked, setDeleteSavesChecked] = useState(false);

  const [doctorGameId, setDoctorGameId] = useState<string>('');
  const [doctorReport, setDoctorReport] = useState<DoctorReport | null>(null);
  const [repairSummary, setRepairSummary] = useState<RepairSummary | null>(null);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);

  const refreshLibrary = () => {
    invoke<InstalledGameRecord[]>('get_installed_games')
      .then((items) => {
        setLibrary(items);
        if (items.length > 0 && !doctorGameId) setDoctorGameId(items[0].id);
      })
      .catch(() => {});
  };

  const refreshCache = () => {
    invoke<CacheStats>('get_download_cache_stats').then(setCacheStats).catch(() => {});
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
  }, [prefs.theme]);

  useEffect(() => {
    invoke<DetectedLauncher[]>('get_detected_launchers')
      .then((list) => {
        setLaunchers(list);
        const firstDetected = list.find((l) => l.detected && l.instances_dir) ?? list[0];
        if (firstDetected?.instances_dir) {
          setTargetDir((prev) => prev || firstDetected.instances_dir || '');
        }
      })
      .catch(() => {});

    invoke<DetectedJava[]>('detect_java_installs').then(setJavaList).catch(() => {});

    invoke<ConnectPreferences>('load_user_preferences')
      .then((loaded) => {
        setPrefs(loaded);
        if (loaded.preferred_instances_dir) setTargetDir(loaded.preferred_instances_dir);
        if (!loaded.onboarding_completed) setShowOnboarding(true);
      })
      .catch(() => {});

    invoke<ValidatedDeepLink | null>('get_pending_deep_link')
      .then((dl) => {
        if (dl) {
          setActiveDeepLink(dl);
          if (dl.server_address) setServerAddress(dl.server_address);
        }
      })
      .catch(() => {});

    refreshLibrary();
    refreshCache();

    const unlisten = listen<ProgressPayload>('install-progress', (ev) => {
      setProgress(ev.payload);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const persistPrefs = async (next: ConnectPreferences) => {
    setPrefs(next);
    try {
      await invoke<ConnectPreferences>('save_user_preferences', { prefs: next });
    } catch {
      // ignore inside pure browser preview
    }
  };

  const completeOnboarding = async () => {
    const next: ConnectPreferences = {
      ...prefs,
      onboarding_completed: true,
      preferred_instances_dir: targetDir,
    };
    await persistPrefs(next);
    setShowOnboarding(false);
    setNotice('Setup saved. You can adjust folders and concurrency anytime in Settings.');
    playBeep(next.sound_enabled, 'ok');
  };

  const pickManifest = async () => {
    setError(null);
    setSummary(null);
    const picked = await openDialog({
      multiple: false,
      filters: [{ name: 'MODX Manifests', extensions: ['json', 'mrpack', 'zip'] }],
    });
    if (typeof picked === 'string') {
      setManifestPath(picked);
      try {
        const parsed = await invoke<ValidatedManifest>('inspect_manifest', { path: picked });
        setManifest(parsed);
        playBeep(prefs.sound_enabled, 'ok');
      } catch (e) {
        setManifest(null);
        setError(String(e));
        playBeep(prefs.sound_enabled, 'warn');
      }
    }
  };

  const pickInstancesDir = async () => {
    const picked = await openDialog({ directory: true, multiple: false });
    if (typeof picked === 'string') {
      setTargetDir(picked);
    }
  };

  const handleValidateDeepLink = async () => {
    setError(null);
    const trimmed = deepLinkInput.trim();
    if (!trimmed) return;
    try {
      const parsed = await invoke<ValidatedDeepLink>('parse_deep_link', { rawUrl: trimmed });
      setActiveDeepLink(parsed);
      if (parsed.server_address) setServerAddress(parsed.server_address);
      setNotice(`Validated ${parsed.action} request for ${parsed.name} (${parsed.minecraft_version} · ${parsed.loader}).`);
      playBeep(prefs.sound_enabled, 'ok');
    } catch (e) {
      setError(String(e));
      playBeep(prefs.sound_enabled, 'warn');
    }
  };

  const runInstall = async () => {
    if (!manifestPath || !targetDir) return;
    setError(null);
    setSummary(null);
    setNotice(null);
    setInstalling(true);
    try {
      const res = await invoke<InstallSummary>('run_install', {
        manifestPath,
        targetInstancesDir: targetDir,
        confirmExisting: confirmOverwrite,
        concurrency: prefs.max_concurrency,
        serverAddress: serverAddress.trim() || null,
      });
      setSummary(res);
      refreshLibrary();
      refreshCache();
      playBeep(prefs.sound_enabled, res.rolled_back ? 'warn' : 'ok');
    } catch (e) {
      setError(String(e));
      playBeep(prefs.sound_enabled, 'warn');
    } finally {
      setInstalling(false);
      setProgress(null);
    }
  };

  const runDoctor = async (id: string) => {
    setDoctorGameId(id);
    setRepairSummary(null);
    setError(null);
    try {
      const rep = await invoke<DoctorReport>('run_instance_doctor', { id });
      setDoctorReport(rep);
      setTab('doctor');
    } catch (e) {
      setError(String(e));
    }
  };

  const runRepair = async (id: string) => {
    setError(null);
    try {
      const res = await invoke<RepairSummary>('repair_instance', { id });
      setRepairSummary(res);
      playBeep(prefs.sound_enabled, 'ok');
      const rep = await invoke<DoctorReport>('run_instance_doctor', { id });
      setDoctorReport(rep);
      refreshLibrary();
    } catch (e) {
      setError(String(e));
      playBeep(prefs.sound_enabled, 'warn');
    }
  };

  const confirmUninstall = async () => {
    if (!uninstallTarget) return;
    setError(null);
    try {
      const msg = await invoke<string>('uninstall_game', {
        id: uninstallTarget.id,
        deleteSaves: deleteSavesChecked,
      });
      setNotice(msg);
      setUninstallTarget(null);
      setDeleteSavesChecked(false);
      refreshLibrary();
    } catch (e) {
      setError(String(e));
    }
  };

  const mascotMood: MascotMood = installing
    ? 'working'
    : error || summary?.rolled_back
    ? 'warning'
    : summary && !summary.rolled_back
    ? 'happy'
    : 'idle';

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'install', label: 'Play & Install', icon: Play },
    { id: 'library', label: `Installed (${library.length})`, icon: Library },
    { id: 'doctor', label: 'Doctor', icon: Stethoscope },
    { id: 'launchers', label: 'Launchers & Java', icon: Cpu },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)] p-4 flex flex-col gap-5">
        <div className="flex items-center gap-2.5">
          <ConnectMascot mood={mascotMood} size={40} />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate">MODX Connect</div>
            <div className="text-[10px] text-[var(--accent-og)] flex items-center gap-1 font-medium">
              <Crown className="w-3 h-3 text-[var(--gold-og)]" />
              Alpha · Unsigned
            </div>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 pt-3 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={() => persistPrefs({ ...prefs, theme: prefs.theme === 'dark' ? 'light' : 'dark' })}
            title="Toggle theme"
            className="flex-1 h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {prefs.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {prefs.theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={() => persistPrefs({ ...prefs, sound_enabled: !prefs.sound_enabled })}
            title="Toggle sound feedback"
            className="h-8 w-8 rounded-md border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {prefs.sound_enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => invoke('launch_prism').catch((e) => setError(String(e)))}
          className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)]" />
          Open Prism Launcher
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-6 overflow-y-auto flex flex-col gap-5">
        {notice && (
          <div className="p-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-xs flex items-center justify-between gap-2 connect-enter">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-300 flex items-start justify-between gap-2 connect-enter">
            <span className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              {error}
            </span>
            <button type="button" onClick={() => setError(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* TAB: PLAY & INSTALL */}
        {tab === 'install' && (
          <div className="space-y-4 connect-enter">
            <header>
              <h1 className="text-xl font-bold tracking-tight">One-Click Safe Installer</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Import a validated `.modx.json` or `.mrpack` manifest, reuse cached SHA-512 files across packs, and roll back cleanly on errors.
              </p>
            </header>

            {activeDeepLink && (
              <div className="p-3.5 rounded-xl border border-[var(--accent-og)]/40 bg-[var(--accent-og)]/10 text-xs space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[var(--accent-og)]" />
                  Deep-link request received ({activeDeepLink.action})
                </div>
                <div className="text-[var(--text-muted)]">
                  {activeDeepLink.name} · Minecraft {activeDeepLink.minecraft_version} · {activeDeepLink.loader}
                  {activeDeepLink.server_address ? ` · Server ${activeDeepLink.server_address}` : ''}
                </div>
              </div>
            )}

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-[var(--accent)]" />
                    1. Manifest
                  </h2>
                  <button
                    type="button"
                    onClick={pickManifest}
                    className="h-8 px-3 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Choose .modx.json / .mrpack
                  </button>
                </div>
                {manifest ? (
                  <div className="text-xs space-y-1.5 pt-1">
                    <div className="font-semibold">{manifest.name}</div>
                    <div className="text-[var(--text-muted)]">
                      Minecraft {manifest.minecraft_version} · {manifest.loader} {manifest.loader_version} · {manifest.files.length} verified file(s)
                    </div>
                    {manifest.warnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-1.5 text-amber-400 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    Select a manifest exported from the MODX website or a supported `.mrpack` archive.
                  </p>
                )}

                <div className="pt-2 border-t border-[var(--border)] flex gap-2">
                  <input
                    type="text"
                    value={deepLinkInput}
                    onChange={(e) => setDeepLinkInput(e.target.value)}
                    placeholder="Optional: paste modx://connect/... deep link"
                    className="flex-1 h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleValidateDeepLink}
                    className="h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] font-medium cursor-pointer"
                  >
                    Validate
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[var(--accent-og)]" />
                    2. Instances Directory
                  </h2>
                  <button
                    type="button"
                    onClick={pickInstancesDir}
                    className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-xs font-medium cursor-pointer"
                  >
                    Browse
                  </button>
                </div>
                <input
                  type="text"
                  value={targetDir}
                  onChange={(e) => setTargetDir(e.target.value)}
                  placeholder="C:\Users\...\AppData\Roaming\PrismLauncher\instances"
                  className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs font-mono"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] text-[var(--text-muted)] mb-1">Optional server host:port</label>
                    <input
                      type="text"
                      value={serverAddress}
                      onChange={(e) => setServerAddress(e.target.value)}
                      placeholder="play.example.net"
                      className="w-full h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                      Parallel downloads ({prefs.max_concurrency})
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={6}
                      value={prefs.max_concurrency}
                      onChange={(e) => persistPrefs({ ...prefs, max_concurrency: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)] mt-1.5"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmOverwrite}
                    onChange={(e) => setConfirmOverwrite(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Allow updating an existing instance (worlds untouched; replaced files backed up as `.modx.bak`)
                </label>
              </div>
            </section>

            <section className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                HTTPS allowlist, SHA-512 cache reuse, bounded retries, staging folder, and automatic rollback enabled.
              </div>
              {installing ? (
                <button
                  type="button"
                  onClick={() => invoke('cancel_install').catch(() => {})}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md border border-red-500/50 text-red-400 text-xs font-semibold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!manifest || !targetDir}
                  onClick={runInstall}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {summary?.rolled_back ? <RotateCcw className="w-3.5 h-3.5" /> : null}
                  {summary?.rolled_back ? 'Retry Safe Install' : 'Validate & Install Instance'}
                </button>
              )}
            </section>

            {progress && (
              <div className="p-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] space-y-2 text-xs connect-enter">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    {progress.phase === 'cached' ? 'Reused from cache:' : 'Downloading:'} <strong>{progress.file_name}</strong>
                  </span>
                  <span className="font-mono">
                    {progress.current}/{progress.total} · {formatBytes(progress.speed_bps)}/s
                    {progress.eta_seconds !== null ? ` · ETA ${progress.eta_seconds}s` : ''}
                    {progress.cache_hits > 0 ? ` · ${progress.cache_hits} cached` : ''}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] transition-all"
                    style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {summary && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-1.5 connect-enter ${
                  summary.rolled_back
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-[var(--accent)]/40 bg-[var(--accent-soft)]'
                }`}
              >
                <div className="font-semibold flex items-center gap-2">
                  {summary.rolled_back ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />}
                  {summary.rolled_back
                    ? 'Installation rolled back safely (no partial instance committed).'
                    : `Installed ${summary.installed_count} file(s) (${summary.cache_hits} reused from cache).`}
                </div>
                <div className="font-mono text-[11px] opacity-80">{summary.instance_dir}</div>
                {summary.failed_files.map((f, i) => (
                  <div key={i} className="text-[11px]">• {f}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: MY INSTALLED GAMES */}
        {tab === 'library' && (
          <div className="space-y-4 connect-enter">
            <header>
              <h1 className="text-xl font-bold tracking-tight">My Installed Games</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Isolated instances installed via MODX Connect. Uninstalling preserves worlds by default.
              </p>
            </header>
            {library.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] text-center space-y-2">
                <p className="text-sm font-medium">No installed modpacks yet</p>
                <p className="text-xs text-[var(--text-muted)]">Import a `.modx.json` or `.mrpack` manifest in Play & Install to populate your library.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {library.map((game) => (
                  <div key={game.id} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold truncate">{game.name}</h3>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Minecraft {game.minecraft_version} · {game.loader} · {formatBytes(game.installed_size_bytes)} · {game.file_count} files
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded shrink-0 ${
                          game.health_status === 'missing'
                            ? 'bg-red-500/15 text-red-400'
                            : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        }`}
                      >
                        {game.health_status}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap justify-between gap-2">
                      <span>Last played: {formatEpoch(game.last_played_epoch)}</span>
                      {game.server_address && <span className="font-mono">Server: {game.server_address}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border)]">
                      <button
                        type="button"
                        onClick={() =>
                          invoke('launch_instance', {
                            id: game.id,
                            instanceFolderName: game.id,
                            serverAddress: game.server_address,
                          })
                            .then(() => {
                              setNotice(`Requested Prism launch for ${game.name}.`);
                              refreshLibrary();
                            })
                            .catch((e) => setError(String(e)))
                        }
                        className="h-7 px-2.5 rounded-md bg-[var(--accent)] text-[#09120E] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Play
                      </button>
                      <button
                        type="button"
                        onClick={() => runDoctor(game.id)}
                        className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" /> Repair / Doctor
                      </button>
                      <button
                        type="button"
                        onClick={() => invoke('open_instance_folder', { path: game.instance_dir }).catch((e) => setError(String(e)))}
                        className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3" /> Folder
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUninstallTarget(game);
                          setDeleteSavesChecked(false);
                        }}
                        className="h-7 px-2.5 rounded-md border border-red-500/40 text-red-400 text-[11px] inline-flex items-center gap-1 ml-auto cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Uninstall
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: INSTALLATION DOCTOR */}
        {tab === 'doctor' && (
          <div className="space-y-4 connect-enter">
            <header>
              <h1 className="text-xl font-bold tracking-tight">Installation Doctor</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Deterministic checks for Java compatibility, missing launcher metadata, zero-byte downloads, duplicates, and memory hints.
              </p>
            </header>
            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center gap-3">
              <select
                value={doctorGameId}
                onChange={(e) => setDoctorGameId(e.target.value)}
                className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs flex-1 min-w-[200px]"
              >
                <option value="">Select installed instance…</option>
                {library.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} (MC {g.minecraft_version} · {g.loader})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!doctorGameId}
                onClick={() => runDoctor(doctorGameId)}
                className="h-9 px-4 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Run Diagnostics
              </button>
              <button
                type="button"
                disabled={!doctorGameId}
                onClick={() => runRepair(doctorGameId)}
                className="h-9 px-4 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                Safe Auto-Repair
              </button>
            </div>

            {repairSummary && (
              <div className="p-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-xs space-y-1">
                <div className="font-semibold">Repaired {repairSummary.repaired_count} item(s)</div>
                {repairSummary.notes.map((n, i) => (
                  <div key={i}>• {n}</div>
                ))}
              </div>
            )}

            {doctorReport && (
              <div className="space-y-3">
                <div className="text-xs text-[var(--text-muted)]">
                  Required Java: <strong>{doctorReport.required_java}+</strong> · Detected: {doctorReport.detected_java_majors.join(', ') || 'None'} · Mod JARs: {doctorReport.mod_file_count}
                </div>
                {doctorReport.issues.length === 0 ? (
                  <div className="p-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
                    No issues detected. Instance structure and Java requirements look healthy.
                  </div>
                ) : (
                  doctorReport.issues.map((issue) => (
                    <div key={issue.id} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1.5">
                          <AlertTriangle className={`w-3.5 h-3.5 ${issue.severity === 'critical' ? 'text-red-400' : 'text-amber-400'}`} />
                          {issue.title}
                        </span>
                        <span className="text-[10px] uppercase text-[var(--text-muted)]">
                          {issue.category} · {issue.can_auto_repair ? 'Auto-repairable' : 'Manual review'}
                        </span>
                      </div>
                      <p className="text-[var(--text-muted)]">{issue.detail}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB: LAUNCHERS & JAVA */}
        {tab === 'launchers' && (
          <div className="space-y-4 connect-enter">
            <header>
              <h1 className="text-xl font-bold tracking-tight">Launchers, Java & Cache</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Honest launcher capability registry, detected Java runtimes, and shared SHA-512 download cache.
              </p>
            </header>

            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Detected Launchers</h2>
              {launchers.map((l) => (
                <div key={l.id} className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{l.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded border border-[var(--border)]">
                      {l.detected ? 'Detected' : 'Not found'} · {l.support_level}
                    </span>
                  </div>
                  <p className="text-[var(--text-muted)]">{l.notes}</p>
                  <div className="text-[10px] text-[var(--text-muted)] flex flex-wrap gap-3">
                    <span>.mrpack: {l.mrpack_import ? 'Yes' : 'No'}</span>
                    <span>Isolated: {l.isolated_instances ? 'Yes' : 'No'}</span>
                    <span>CLI Launch: {l.direct_launch_cli ? 'Yes' : 'Guided'}</span>
                    <span>Direct Join: {l.direct_server_join ? 'Yes' : 'Guided'}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
                <h2 className="text-sm font-semibold">Java Runtimes ({javaList.length})</h2>
                {javaList.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No Java runtimes auto-detected in standard paths.</p>
                ) : (
                  javaList.map((j) => (
                    <div key={j.path} className="text-xs border-t border-[var(--border)] pt-2">
                      <div className="font-semibold">Java {j.major_version} ({j.version_raw})</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">{j.path}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-[var(--accent)]" />
                    Shared Download Cache
                  </h2>
                  <button
                    type="button"
                    onClick={() => invoke<CacheStats>('clear_download_cache').then(setCacheStats).catch((e) => setError(String(e)))}
                    className="h-7 px-2.5 rounded border border-[var(--border)] text-[11px] cursor-pointer"
                  >
                    Clear Cache
                  </button>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {cacheStats
                    ? `${cacheStats.file_count} verified file(s) · ${formatBytes(cacheStats.total_bytes)}`
                    : 'Loading cache stats…'}
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">
                  Files are keyed strictly by SHA-512 digest and reused across multiple modpacks automatically.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB: SETTINGS */}
        {tab === 'settings' && (
          <div className="space-y-4 connect-enter max-w-xl">
            <header>
              <h1 className="text-xl font-bold tracking-tight">Settings</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Preferences are stored locally in your OS app data directory.</p>
            </header>
            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Default instances folder</label>
                <input
                  type="text"
                  value={prefs.preferred_instances_dir}
                  onChange={(e) => persistPrefs({ ...prefs, preferred_instances_dir: e.target.value })}
                  className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Download concurrency ({prefs.max_concurrency})
                </label>
                <input
                  type="range"
                  min={1}
                  max={6}
                  value={prefs.max_concurrency}
                  onChange={(e) => persistPrefs({ ...prefs, max_concurrency: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--elevated)] font-medium cursor-pointer"
              >
                Re-run First-Time Setup
              </button>
            </div>
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs space-y-1">
              <div className="font-semibold">Experimental Unsigned Build Notice</div>
              <p className="text-[var(--text-muted)]">
                Alpha builds distributed via GitHub Actions are unsigned. Always verify release sources and never bypass OS security warnings for untrusted files.
              </p>
            </div>
          </div>
        )}

        <footer className="mt-auto pt-3 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)] flex flex-wrap justify-between gap-2">
          <span>Created by Hasith Chimmiri (CreativeOG123) · MODX Ecosystem</span>
          <span>Not affiliated with Mojang, Microsoft, or Prism Launcher</span>
        </footer>
      </main>

      {/* First-Time Onboarding Modal */}
      {showOnboarding && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 connect-enter">
            <div className="flex items-center gap-3">
              <ConnectMascot mood="happy" size={50} />
              <div>
                <h2 className="text-base font-bold">Welcome to MODX Connect</h2>
                <p className="text-xs text-[var(--text-muted)]">Review detected launchers & approve your instances folder.</p>
              </div>
            </div>
            <div className="text-xs space-y-2 p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
              <div><strong>Detected launchers:</strong> {launchers.filter((l) => l.detected).map((l) => l.name).join(', ') || 'None detected yet (manual browse available)'}</div>
              <div><strong>Detected Java:</strong> {javaList.map((j) => `Java ${j.major_version}`).join(', ') || 'None auto-detected'}</div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Approved instances folder</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={targetDir}
                  onChange={(e) => setTargetDir(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={pickInstancesDir}
                  className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-xs cursor-pointer"
                >
                  Browse
                </button>
              </div>
            </div>
            <label className="flex items-start gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={onboardingApproved}
                onChange={(e) => setOnboardingApproved(e.target.checked)}
                className="accent-[var(--accent)] mt-0.5"
              />
              I approve MODX Connect reading/writing isolated modpack folders inside the directory above. Existing worlds are never overwritten.
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={!onboardingApproved}
                onClick={completeOnboarding}
                className="h-9 px-4 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Finish Setup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save-Preserving Uninstall Modal */}
      {uninstallTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 connect-enter">
            <h2 className="text-base font-bold">Uninstall {uninstallTarget.name}?</h2>
            <p className="text-xs text-[var(--text-muted)]">
              By default, your <code className="font-mono">saves/</code> worlds are moved safely into a backup folder inside your instances directory.
            </p>
            <label className="flex items-start gap-2 text-xs text-red-400 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteSavesChecked}
                onChange={(e) => setDeleteSavesChecked(e.target.checked)}
                className="mt-0.5"
              />
              Also permanently delete saved worlds (cannot be undone).
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUninstallTarget(null)}
                className="h-8 px-3 rounded-md border border-[var(--border)] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmUninstall}
                className="h-8 px-3 rounded-md bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Uninstall
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
