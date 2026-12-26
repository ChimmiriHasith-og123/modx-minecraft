import React, { useEffect, useMemo, useState } from 'react';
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
  ArrowLeftRight,
  FileCheck2,
  Smartphone,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { ConnectMascot, type MascotMood } from './ConnectMascot';
import type {
  AppUpdateCheckResult,
  CacheStats,
  ConnectPreferences,
  DetectedJava,
  DetectedLauncher,
  DoctorReport,
  InstalledGameRecord,
  InstallSummary,
  LaunchOutcome,
  ProfilePrepResult,
  ProgressPayload,
  RepairSummary,
  ValidatedDeepLink,
  ValidatedManifest,
} from './types';

type NavTab = 'install' | 'studio' | 'library' | 'doctor' | 'launchers' | 'settings';

function validateStudioUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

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
  preferred_launcher_id: '',
  preferred_instances_dir: '',
  manual_launcher_paths: {},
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

  const [selectedLauncherId, setSelectedLauncherId] = useState('');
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
  const [lastLaunch, setLastLaunch] = useState<LaunchOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [library, setLibrary] = useState<InstalledGameRecord[]>([]);
  const [relinkTarget, setRelinkTarget] = useState<InstalledGameRecord | null>(null);
  const [relinkLauncherId, setRelinkLauncherId] = useState('');
  const [uninstallTarget, setUninstallTarget] = useState<InstalledGameRecord | null>(null);
  const [deleteSavesChecked, setDeleteSavesChecked] = useState(false);

  const [doctorGameId, setDoctorGameId] = useState<string>('');
  const [doctorReport, setDoctorReport] = useState<DoctorReport | null>(null);
  const [repairSummary, setRepairSummary] = useState<RepairSummary | null>(null);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);

  const [studioUrlInput, setStudioUrlInput] = useState<string>(() => {
    try {
      return localStorage.getItem('modx.connect.studioUrl') ?? '';
    } catch {
      return '';
    }
  });
  const [activeStudioUrl, setActiveStudioUrl] = useState<string | null>(() => {
    try {
      return validateStudioUrl(localStorage.getItem('modx.connect.studioUrl') ?? '');
    } catch {
      return null;
    }
  });
  const [updateRepo, setUpdateRepo] = useState<string>(() => {
    try {
      return localStorage.getItem('modx.connect.updateRepo') ?? '';
    } catch {
      return '';
    }
  });
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateResult, setUpdateResult] = useState<AppUpdateCheckResult | null>(null);

  const isAndroidUi = useMemo(
    () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent),
    []
  );

  const recommendedLauncher = useMemo(
    () =>
      launchers.find((l) => l.recommended) ??
      launchers.find((l) => l.detected) ??
      launchers[0],
    [launchers]
  );

  const activeLauncher = useMemo(
    () =>
      launchers.find((l) => l.id === (selectedLauncherId || prefs.preferred_launcher_id)) ??
      recommendedLauncher,
    [launchers, selectedLauncherId, prefs.preferred_launcher_id, recommendedLauncher]
  );

  const compatibleLaunchers = useMemo(
    () =>
      launchers.filter((l) =>
        isAndroidUi ? l.platform === 'android' : l.platform !== 'android'
      ),
    [launchers, isAndroidUi]
  );

  const refreshLaunchers = () => {
    invoke<DetectedLauncher[]>('get_detected_launchers')
      .then((list) => {
        setLaunchers(list);
        const rec = list.find((l) => l.recommended) ?? list.find((l) => l.detected) ?? list[0];
        if (rec) {
          setSelectedLauncherId((prev) => prev || rec.id);
          if (rec.instances_dir) {
            setTargetDir((prev) => prev || rec.instances_dir || '');
          }
        }
      })
      .catch(() => {});
  };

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
    invoke<ConnectPreferences>('load_user_preferences')
      .then((loaded) => {
        setPrefs({
          ...DEFAULT_PREFS,
          ...loaded,
          manual_launcher_paths: loaded.manual_launcher_paths ?? {},
        });
        if (loaded.preferred_launcher_id) setSelectedLauncherId(loaded.preferred_launcher_id);
        if (loaded.preferred_instances_dir) setTargetDir(loaded.preferred_instances_dir);
        if (!loaded.onboarding_completed) setShowOnboarding(true);
      })
      .catch(() => {});

    refreshLaunchers();
    invoke<DetectedJava[]>('detect_java_installs').then(setJavaList).catch(() => {});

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
      refreshLaunchers();
    } catch {
      // ignore inside pure browser preview
    }
  };

  const handleSelectPreferredLauncher = async (launcherId: string) => {
    setSelectedLauncherId(launcherId);
    const chosen = launchers.find((l) => l.id === launcherId);
    const nextDir = chosen?.instances_dir && !targetDir ? chosen.instances_dir : targetDir;
    if (chosen?.instances_dir && !targetDir) {
      setTargetDir(chosen.instances_dir);
    }
    await persistPrefs({
      ...prefs,
      preferred_launcher_id: launcherId,
      preferred_instances_dir: nextDir,
    });
  };

  const completeOnboarding = async () => {
    const chosenId = selectedLauncherId || recommendedLauncher?.id || '';
    const next: ConnectPreferences = {
      ...prefs,
      onboarding_completed: true,
      preferred_launcher_id: chosenId,
      preferred_instances_dir: targetDir,
    };
    await persistPrefs(next);
    setShowOnboarding(false);
    setNotice('Setup saved. MODX Connect will remember your preferred launcher and folder.');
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

  const pickManualLauncherExe = async (launcherId: string) => {
    setError(null);
    const picked = await openDialog({
      multiple: false,
      filters: [{ name: 'Launcher Executable', extensions: ['exe', 'jar', 'AppImage'] }],
    });
    if (typeof picked === 'string') {
      try {
        const updated = await invoke<ConnectPreferences>('set_manual_launcher_path', {
          launcherId,
          path: picked,
        });
        setPrefs(updated);
        refreshLaunchers();
        setNotice(`Linked manual executable for ${launcherId}.`);
        playBeep(prefs.sound_enabled, 'ok');
      } catch (e) {
        setError(String(e));
        playBeep(prefs.sound_enabled, 'warn');
      }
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

  const handleOpenSelectedLauncher = async (launcherId?: string) => {
    setError(null);
    try {
      const outcome = await invoke<LaunchOutcome>('open_launcher', {
        launcherId: launcherId ?? activeLauncher?.id ?? null,
      });
      setLastLaunch(outcome);
      if (!outcome.ok) {
        setError(outcome.message);
        playBeep(prefs.sound_enabled, 'warn');
      } else {
        setNotice(outcome.message);
        playBeep(prefs.sound_enabled, 'ok');
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const handlePlayInstance = async (game: InstalledGameRecord) => {
    setError(null);
    setLastLaunch(null);
    try {
      const outcome = await invoke<LaunchOutcome>('launch_instance', {
        id: game.id,
        launcherId: game.launcher_id || activeLauncher?.id || null,
      });
      setLastLaunch(outcome);
      if (outcome.ok) {
        setNotice(outcome.message);
        playBeep(prefs.sound_enabled, 'ok');
        refreshLibrary();
      } else {
        setError(outcome.message);
        playBeep(prefs.sound_enabled, 'warn');
      }
    } catch (e) {
      setError(String(e));
      playBeep(prefs.sound_enabled, 'warn');
    }
  };

  const handlePrepareProfile = async (game: InstalledGameRecord) => {
    setError(null);
    try {
      const res = await invoke<ProfilePrepResult>('prepare_launcher_profile', {
        id: game.id,
        launcherBaseDir: null,
      });
      setNotice(res.warnings.length > 0 ? `${res.message} Note: ${res.warnings[0]}` : res.message);
      playBeep(prefs.sound_enabled, 'ok');
    } catch (e) {
      setError(String(e));
      playBeep(prefs.sound_enabled, 'warn');
    }
  };

  const confirmRelink = async () => {
    if (!relinkTarget || !relinkLauncherId) return;
    setError(null);
    try {
      const updated = await invoke<InstalledGameRecord>('relink_instance', {
        id: relinkTarget.id,
        targetLauncherId: relinkLauncherId,
      });
      setNotice(`Connected '${updated.name}' to ${launcherDisplayName(updated.launcher_id)} — zero mods redownloaded.`);
      setRelinkTarget(null);
      refreshLibrary();
      playBeep(prefs.sound_enabled, 'ok');
    } catch (e) {
      setError(String(e));
      playBeep(prefs.sound_enabled, 'warn');
    }
  };

  const launcherDisplayName = (id: string) =>
    launchers.find((l) => l.id === id)?.name ?? id;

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
        launcherId: activeLauncher?.id || null,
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

  const handleOpenStudioUrl = () => {
    setError(null);
    const valid = validateStudioUrl(studioUrlInput);
    if (!valid) {
      setError('Enter a valid https:// URL or http://localhost:3000 address for your MODX web server.');
      return;
    }
    setActiveStudioUrl(valid);
    try {
      localStorage.setItem('modx.connect.studioUrl', valid);
    } catch {
      // ignore storage block
    }
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    setError(null);
    try {
      try {
        localStorage.setItem('modx.connect.updateRepo', updateRepo.trim());
      } catch {
        // ignore storage block
      }
      const res = await invoke<AppUpdateCheckResult>('check_app_updates', {
        repoSlug: updateRepo.trim(),
      });
      setUpdateResult(res);
    } catch (e) {
      setError(`Update check failed: ${String(e)}`);
    } finally {
      setCheckingUpdates(false);
    }
  };

  const navItems: Array<{ id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'install', label: 'Play & Install', shortLabel: 'Install', icon: Play },
    { id: 'studio', label: 'Full MODX Studio', shortLabel: 'Studio', icon: Globe },
    { id: 'library', label: `Installed (${library.length})`, shortLabel: 'Library', icon: Library },
    { id: 'doctor', label: 'Doctor', shortLabel: 'Doctor', icon: Stethoscope },
    { id: 'launchers', label: 'Launchers & Java', shortLabel: 'Launchers', icon: Cpu },
    { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)] p-4 flex-col gap-5">
        <div className="flex items-center gap-2.5">
          <ConnectMascot mood={mascotMood} size={40} />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate">MODX Connect</div>
            <div className="text-[10px] text-[var(--accent-og)] flex items-center gap-1 font-medium">
              <Crown className="w-3 h-3 text-[var(--gold-og)]" />
              v0.1.0 · Unified Companion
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
          onClick={() => handleOpenSelectedLauncher(activeLauncher?.id)}
          className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">Open {activeLauncher?.name ?? 'Launcher'}</span>
        </button>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--sidebar)]">
        <div className="flex items-center gap-2">
          <ConnectMascot mood={mascotMood} size={30} />
          <div>
            <div className="text-sm font-bold leading-tight">MODX Connect</div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {activeLauncher ? `Target: ${activeLauncher.name}` : 'Select launcher'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleOpenSelectedLauncher(activeLauncher?.id)}
          className="h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[11px] font-medium inline-flex items-center gap-1"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)]" />
          Open
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 md:pb-6 overflow-y-auto flex flex-col gap-5">
        {notice && (
          <div className="p-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-xs flex items-center justify-between gap-2 connect-enter">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-300 flex items-start justify-between gap-2 connect-enter">
            <span className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </span>
            <button type="button" onClick={() => setError(null)} className="opacity-70 hover:opacity-100 cursor-pointer shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {/* Honest Launch Handoff Card */}
        {lastLaunch && (
          <div className="p-3.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--surface)] text-xs space-y-1.5 connect-enter">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5">
                {lastLaunch.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                {lastLaunch.launcher_name} — {lastLaunch.status.replace(/-/g, ' ')}
              </span>
              <button
                type="button"
                onClick={() => setLastLaunch(null)}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-[var(--text-muted)]">{lastLaunch.message}</p>
            {lastLaunch.remaining_steps.length > 0 && (
              <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-[var(--text-muted)] pt-1">
                {lastLaunch.remaining_steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            )}
            <p className="text-[10px] text-[var(--text-muted)] opacity-80">
              Launch confirmation: pending inside {lastLaunch.launcher_name} (MODX never fakes game-running status).
            </p>
          </div>
        )}

        {/* TAB: PLAY & INSTALL */}
        {tab === 'install' && (
          <div className="space-y-4 connect-enter">
            <header>
              <h1 className="text-xl font-bold tracking-tight">One-Click Safe Installer</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Choose your launcher once, import a `.modx.json` or `.mrpack` manifest, reuse cached SHA-512 files, and roll back cleanly on errors.
              </p>
            </header>

            {isAndroidUi && (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs flex items-start gap-2">
                <Smartphone className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong>Android Companion Mode:</strong> Targets <strong>MJ Launcher</strong> (<code>git.artdeell.mjlaunch</code>) and <strong>PojavLauncher</strong> (<code>net.kdt.pojavlaunch</code>) using standard Android intents. Keep 2–3 GB RAM free for Android OS and test without heavy desktop shaders first.
                </div>
              </div>
            )}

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
                <div className="flex items-center justify-between gap-2 flex-wrap">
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
                    2. Target Launcher & Folder
                  </h2>
                  <button
                    type="button"
                    onClick={pickInstancesDir}
                    className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-xs font-medium cursor-pointer"
                  >
                    Browse
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                    Preferred launcher (never defaults to missing Prism)
                  </label>
                  <select
                    value={activeLauncher?.id ?? ''}
                    onChange={(e) => handleSelectPreferredLauncher(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs"
                  >
                    {compatibleLaunchers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                        {l.detected ? ' (Detected)' : ' (Not detected)'}
                        {l.recommended ? ' — Recommended' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={targetDir}
                  onChange={(e) => setTargetDir(e.target.value)}
                  placeholder="Select approved instances directory…"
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
                Resumable HTTPS downloads, SHA-512 cache reuse, staging folder, and automatic rollback enabled.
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
                  {summary?.rolled_back ? 'Retry Safe Install' : `Install for ${activeLauncher?.name ?? 'Launcher'}`}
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

        {/* TAB: FULL MODX STUDIO */}
        {tab === 'studio' && (
          <div className="space-y-4 connect-enter flex-1 flex flex-col min-h-[480px]">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold tracking-tight">Full MODX Studio</h1>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Browse Modrinth &amp; CurseForge mods, run AI Builder, manage My Modpacks, and inspect Hosting Hub inside MODX Connect. API keys stay strictly on your server.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  value={studioUrlInput}
                  onChange={(e) => setStudioUrlInput(e.target.value)}
                  placeholder="https://your-modx-url or http://localhost:3000"
                  className="h-8 w-64 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[11px] font-mono"
                />
                <button
                  type="button"
                  onClick={handleOpenStudioUrl}
                  className="h-8 px-3 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold cursor-pointer"
                >
                  Load Studio
                </button>
                {activeStudioUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStudioUrl(null);
                    }}
                    className="h-8 px-2.5 rounded-md border border-[var(--border)] text-[11px] cursor-pointer"
                  >
                    Unload
                  </button>
                )}
              </div>
            </header>

            {activeStudioUrl ? (
              <div className="flex-1 min-h-[420px] rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] flex flex-col">
                <div className="px-3 py-1.5 border-b border-[var(--border)] flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span className="font-mono truncate">{activeStudioUrl}</span>
                  <a
                    href={activeStudioUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[var(--accent)] shrink-0 ml-2"
                  >
                    Open in Browser <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <iframe
                  title="Full MODX Studio"
                  src={activeStudioUrl}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups"
                  className="w-full flex-1 min-h-[420px] border-0 bg-[var(--bg)]"
                />
              </div>
            ) : (
              <div className="p-8 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
                <Globe className="w-7 h-7 text-[var(--accent)] mx-auto" />
                <div className="text-sm font-semibold">Connect your MODX Web Studio URL</div>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  Enter your deployed <code className="font-mono">https://</code> MODX address or a local server (<code className="font-mono">http://localhost:3000</code>). This keeps CurseForge and AI keys safely on the server while giving you the full website inside this app.
                </p>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const localUrl = 'http://localhost:3000';
                      setStudioUrlInput(localUrl);
                      setActiveStudioUrl(localUrl);
                      try {
                        localStorage.setItem('modx.connect.studioUrl', localUrl);
                      } catch {
                        // ignore
                      }
                    }}
                    className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-xs cursor-pointer"
                  >
                    Use Local (localhost:3000)
                  </button>
                </div>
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
                Play respects each instance’s linked launcher. Switch launchers anytime without redownloading mods.
              </p>
            </header>
            {library.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] text-center space-y-2">
                <p className="text-sm font-medium">No installed modpacks yet</p>
                <p className="text-xs text-[var(--text-muted)]">Import a `.modx.json` or `.mrpack` manifest in Play & Install to populate your library.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {library.map((game) => {
                  const adapter = launchers.find((l) => l.id === game.launcher_id);
                  return (
                    <div key={game.id} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold truncate">{game.name}</h3>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            MC {game.minecraft_version} · {game.loader} · {launcherDisplayName(game.launcher_id)} · {formatBytes(game.installed_size_bytes)}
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
                          onClick={() => handlePlayInstance(game)}
                          className="h-7 px-2.5 rounded-md bg-[var(--accent)] text-[#09120E] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> Play ({launcherDisplayName(game.launcher_id)})
                        </button>
                        {adapter?.supports_profile_automation && (
                          <button
                            type="button"
                            onClick={() => handlePrepareProfile(game)}
                            className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileCheck2 className="w-3 h-3" /> Prepare Profile
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRelinkTarget(game);
                            setRelinkLauncherId(game.launcher_id);
                          }}
                          className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" /> Switch Launcher
                        </button>
                        <button
                          type="button"
                          onClick={() => runDoctor(game.id)}
                          className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" /> Doctor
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
                  );
                })}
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
                Launcher-aware diagnostics for Java compatibility, profile metadata, corrupt downloads, duplicates, and memory hints.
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
                    {g.name} ({launcherDisplayName(g.launcher_id)} · MC {g.minecraft_version})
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
                Universal adapter registry covering Windows and Android launchers. Set your default or locate a launcher manually.
              </p>
            </header>

            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Launcher Adapters</h2>
              {launchers.map((l) => (
                <div key={l.id} className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-2">
                      {l.name}
                      {l.recommended && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
                          Recommended
                        </span>
                      )}
                      {activeLauncher?.id === l.id && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--accent)]/40 text-[var(--accent)]">
                          Default
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] px-2 py-0.5 rounded border border-[var(--border)]">
                        {l.platform} · {l.detected ? 'Detected' : 'Not found'} · {l.support_level}
                      </span>
                      {l.platform !== 'android' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectPreferredLauncher(l.id)}
                            className="h-6 px-2 rounded border border-[var(--border)] bg-[var(--elevated)] text-[10px] cursor-pointer"
                          >
                            Set Default
                          </button>
                          <button
                            type="button"
                            onClick={() => pickManualLauncherExe(l.id)}
                            className="h-6 px-2 rounded border border-[var(--border)] text-[10px] cursor-pointer"
                          >
                            Locate
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-[var(--text-muted)]">{l.notes}</p>
                  {l.executable_path && (
                    <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                      Executable: {l.executable_path}
                    </div>
                  )}
                  {l.android_package_name && (
                    <div className="text-[10px] font-mono text-[var(--text-muted)]">
                      Android package: {l.android_package_name}
                    </div>
                  )}
                  <div className="text-[10px] text-[var(--text-muted)] flex flex-wrap gap-3">
                    <span>.mrpack: {l.mrpack_import ? 'Yes' : 'No'}</span>
                    <span>Isolated: {l.isolated_instances ? 'Yes' : 'No'}</span>
                    <span>Profile auto: {l.supports_profile_automation ? 'Yes' : 'Manual'}</span>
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
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Preferences are remembered locally across installs.</p>
            </header>
            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Preferred launcher</label>
                <select
                  value={activeLauncher?.id ?? ''}
                  onChange={(e) => handleSelectPreferredLauncher(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)]"
                >
                  {compatibleLaunchers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} {l.detected ? '(Detected)' : '(Not found)'} {l.recommended ? '— Recommended' : ''}
                    </option>
                  ))}
                </select>
              </div>
              {activeLauncher && activeLauncher.platform !== 'android' && (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">Manual executable override ({activeLauncher.name})</div>
                    <div className="font-mono text-[10px] truncate">
                      {prefs.manual_launcher_paths?.[activeLauncher.id] ?? activeLauncher.executable_path ?? 'Not set'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => pickManualLauncherExe(activeLauncher.id)}
                    className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--elevated)] text-[11px] shrink-0 cursor-pointer"
                  >
                    Browse Exe
                  </button>
                </div>
              )}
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
            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Application Updates</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Current version: <strong>v0.1.0</strong> · Checks official GitHub Releases only (never auto-installs unverified binaries).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={updateRepo}
                  onChange={(e) => setUpdateRepo(e.target.value)}
                  placeholder="owner/repo (e.g. CreativeOG123/MODX)"
                  className="flex-1 min-w-[200px] h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[11px] font-mono"
                />
                <button
                  type="button"
                  disabled={checkingUpdates}
                  onClick={handleCheckUpdates}
                  className="h-8 px-3 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
                  {checkingUpdates ? 'Checking…' : 'Check for Updates'}
                </button>
              </div>
              {updateResult && (
                <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] space-y-2">
                  <div className="font-medium">{updateResult.message}</div>
                  {updateResult.release_url && (
                    <a
                      href={updateResult.release_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                    >
                      Open Release Page on GitHub <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {updateResult.assets.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-[var(--border)]">
                      {updateResult.assets.map((asset) => (
                        <div key={asset.download_url} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono truncate">{asset.name}</span>
                          <a
                            href={asset.download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[var(--accent)] hover:underline shrink-0"
                          >
                            Download ({formatBytes(asset.size_bytes)})
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Your modpacks, worlds, launcher preferences, and download cache stay preserved when you update.
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs space-y-1">
              <div className="font-semibold">Unsigned Experimental Build Notice</div>
              <p className="text-[var(--text-muted)]">
                Windows NSIS/MSI and Android debug-signed APK artifacts built via GitHub Actions are community builds. Always verify release sources. Physical Windows &amp; Android device checks are still required before marking full automation verified.
              </p>
            </div>
          </div>
        )}

        <footer className="mt-auto pt-3 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)] flex flex-wrap justify-between gap-2">
          <span>Created by Hasith Chimmiri (CreativeOG123) · MODX Ecosystem</span>
          <span>Not affiliated with Mojang, Microsoft, SKlauncher, or Prism Launcher</span>
        </footer>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--sidebar)]/95 backdrop-blur-sm grid grid-cols-6 px-1 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-md text-[10px] font-medium ${
                active ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              {item.shortLabel}
            </button>
          );
        })}
      </nav>

      {/* First-Time Onboarding Modal */}
      {showOnboarding && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 connect-enter max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3">
              <ConnectMascot mood="happy" size={50} />
              <div>
                <h2 className="text-base font-bold">Welcome to MODX Connect</h2>
                <p className="text-xs text-[var(--text-muted)]">Select your preferred launcher & approve your instances folder.</p>
              </div>
            </div>
            <div className="text-xs space-y-2 p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
              <div><strong>Detected launchers:</strong> {launchers.filter((l) => l.detected).map((l) => l.name).join(', ') || 'None detected yet (browse manually below)'}</div>
              <div><strong>Detected Java:</strong> {javaList.map((j) => `Java ${j.major_version}`).join(', ') || 'None auto-detected'}</div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Preferred launcher</label>
              <select
                value={selectedLauncherId || recommendedLauncher?.id || ''}
                onChange={(e) => handleSelectPreferredLauncher(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs"
              >
                {compatibleLaunchers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} {l.detected ? '(Detected)' : '(Not detected)'} {l.recommended ? '— Recommended' : ''}
                  </option>
                ))}
              </select>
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
              I approve MODX Connect reading/writing isolated modpack folders inside the directory above. Existing worlds and launcher accounts are never overwritten.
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

      {/* Switch Launcher Modal (Zero Redownload) */}
      {relinkTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 connect-enter">
            <h2 className="text-base font-bold">Switch Launcher for {relinkTarget.name}</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Connects this existing isolated instance to another compatible launcher without redownloading mods or touching your worlds.
            </p>
            <select
              value={relinkLauncherId}
              onChange={(e) => setRelinkLauncherId(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs"
            >
              {compatibleLaunchers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.detected ? '(Detected)' : ''}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRelinkTarget(null)}
                className="h-8 px-3 rounded-md border border-[var(--border)] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRelink}
                className="h-8 px-3 rounded-md bg-[var(--accent)] text-[#09120E] text-xs font-semibold cursor-pointer"
              >
                Switch Launcher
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
