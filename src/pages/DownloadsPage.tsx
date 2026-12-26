import React from 'react';
import {
  Download,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ShieldCheck,
  Minus,
  Monitor,
  Smartphone,
  Globe,
  RefreshCw,
} from 'lucide-react';
import {
  LAUNCHER_CAPABILITIES,
  checkForAppUpdates,
  isValidGitHubRepoSlug,
  parseGitHubReleasePayload,
  type AppUpdateCheckResult,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatBytes, formatRelativeDate } from '../lib/format.ts';
import { detectTargetPlatform, loadPreferredLauncherId, savePreferredLauncherId } from '../lib/runtime.ts';
import { Button, EmptyState } from '../components/UI.tsx';

export const DownloadsPage: React.FC = () => {
  const { downloadHistory, setRoute } = useWorkspace();
  const [platform] = React.useState(() => detectTargetPlatform());
  const [preferredLauncher, setPreferredLauncher] = React.useState(() =>
    loadPreferredLauncherId(platform)
  );
  const [releaseRepo, setReleaseRepo] = React.useState('');
  const [checkingUpdates, setCheckingUpdates] = React.useState(false);
  const [updateResult, setUpdateResult] = React.useState<AppUpdateCheckResult | null>(null);

  const handleLauncherChange = (id: string) => {
    setPreferredLauncher(id);
    savePreferredLauncherId(id);
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    try {
      const trimmed = releaseRepo.trim();
      const query = trimmed && isValidGitHubRepoSlug(trimmed) ? `?repo=${encodeURIComponent(trimmed)}` : '';
      const serverRes = await fetch(`/api/releases/latest${query}`);
      if (serverRes.ok) {
        const data = (await serverRes.json()) as {
          configured?: boolean;
          repo?: string;
          release?: unknown;
        };
        if (data.configured && data.release) {
          if (data.repo && !trimmed) setReleaseRepo(data.repo);
          setUpdateResult(parseGitHubReleasePayload(data.release, '0.1.0'));
          return;
        }
      }
      setUpdateResult(await checkForAppUpdates(trimmed, '0.1.0'));
    } catch {
      setUpdateResult(await checkForAppUpdates(releaseRepo.trim(), '0.1.0'));
    } finally {
      setCheckingUpdates(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Downloads & Install</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Use MODX directly in your browser, or install the unified MODX app on Windows or Android for automatic local installation.
        </p>
      </div>

      {/* Unified Two-Choice Product Section */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-col gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <Globe className="w-4 h-4 text-[var(--accent)]" />
            1. Use in Browser
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
            Discover mods, build packs with AI, inspect compatibility, and hand off directly via <code className="font-mono">modx://</code> links or optional manual exports. Zero installation required.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setRoute('modpacks')}>
            Open My Modpacks
          </Button>
        </div>

        <div className="p-5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/20 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Monitor className="w-4 h-4 text-[var(--accent)]" />
              2. Windows App (NSIS / MSI)
            </span>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
              v0.1.0 · Unsigned
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
            Unified Tauri 2 companion supporting <strong>SKlauncher</strong> (safe <code className="font-mono">launcher_profiles.json</code> merge), <strong>Prism Launcher</strong>, Modrinth App, CurseForge, and ATLauncher with resumable downloads &amp; rollback.
          </p>
          <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            Built via GitHub Actions (<code className="font-mono">modx-connect.yml</code> → Windows artifact)
          </span>
        </div>

        <div className="p-5 rounded-xl border border-[#A56AEF]/35 bg-[#A56AEF]/10 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Smartphone className="w-4 h-4 text-[#C69AF9]" />
              3. Android App (APK)
            </span>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
              v0.1.0 · Device test pending
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex-1">
            Real Tauri 2 Android build targeting <strong>MJ Launcher</strong> (<code className="font-mono">git.artdeell.mjlaunch</code>) and <strong>PojavLauncher</strong> (<code className="font-mono">net.kdt.pojavlaunch</code>) with scoped-storage safety, <code className="font-mono">.mrpack</code> share handoff, and low-RAM guidance.
          </p>
          <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C69AF9] shrink-0" />
            Built via GitHub Actions (<code className="font-mono">modx-connect.yml</code> → APK artifact)
          </span>
        </div>
      </section>

      {/* Default Launcher Preference */}
      <section className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text)]">Default launcher preference</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Remembered for Play actions and install guides. Detected platform: <span className="capitalize font-medium text-[var(--text)]">{platform}</span>.
          </p>
        </div>
        <select
          value={preferredLauncher}
          onChange={(e) => handleLauncherChange(e.target.value)}
          aria-label="Preferred launcher"
          className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] min-w-[220px]"
        >
          {LAUNCHER_CAPABILITIES.map((cap) => (
            <option key={cap.id} value={cap.id}>
              {cap.name} ({cap.platform})
            </option>
          ))}
        </select>
      </section>

      {/* Safe Update Checker (GitHub Releases) */}
      <section className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">Check for Companion Updates</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Current companion release: <strong>v0.1.0</strong>. Reads official GitHub Releases only and never auto-installs unverified files.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={releaseRepo}
              onChange={(e) => setReleaseRepo(e.target.value)}
              placeholder="owner/repo (optional)"
              aria-label="GitHub repository slug"
              className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs font-mono text-[var(--text)] w-48"
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={checkingUpdates}
              onClick={handleCheckUpdates}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
              {checkingUpdates ? 'Checking…' : 'Check Updates'}
            </Button>
          </div>
        </div>
        {updateResult && (
          <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] text-xs space-y-2">
            <div className="text-[var(--text)] font-medium">{updateResult.message}</div>
            {updateResult.releaseUrl && (
              <a
                href={updateResult.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
              >
                View Official GitHub Release <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {updateResult.assets.length > 0 && (
              <div className="space-y-1 pt-2 border-t border-[var(--border-subtle)]">
                {updateResult.assets.map((asset) => (
                  <div key={asset.downloadUrl} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-[var(--text-secondary)] truncate">{asset.name}</span>
                    <a
                      href={asset.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] hover:underline shrink-0"
                    >
                      Download ({formatBytes(asset.sizeBytes)})
                    </a>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[11px] text-[var(--text-muted)]">
              Updating preserves all modpacks, saved worlds, launcher preferences, and download caches.
            </p>
          </div>
        )}
      </section>

      {downloadHistory.length === 0 ? (
        <EmptyState
          icon={<Download className="w-5 h-5" />}
          title="No exports recorded yet"
          description="Export a .mrpack archive, lockfile, or server manifest from My Modpacks or Sync to see it here."
          action={
            <Button variant="primary" size="sm" onClick={() => setRoute('modpacks')}>
              Open My Modpacks
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                <th className="py-2.5 px-4 font-medium">File</th>
                <th className="py-2.5 px-4 font-medium">Pack</th>
                <th className="py-2.5 px-4 font-medium">Format</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Size</th>
                <th className="py-2.5 px-4 font-medium text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {downloadHistory.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--elevated)]/40">
                  <td className="py-3 px-4 font-mono text-[var(--text)]">{item.fileName}</td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">{item.packName ?? '—'}</td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">{item.format}</td>
                  <td className="py-3 px-4">
                    {item.status === 'completed' ? (
                      <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--error)]">
                        <XCircle className="w-3.5 h-3.5" /> Failed
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[var(--text-secondary)]">
                    {formatBytes(item.sizeBytes)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[var(--text-muted)]">
                    {formatRelativeDate(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Universal Launcher Capability Registry */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--text)]">Universal Launcher Adapter Registry</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Every launcher uses its own documented adapter. Authentication stays strictly inside your chosen launcher.
          </p>
        </div>
        <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)]">
          <table className="w-full text-left text-xs min-w-[780px]">
            <thead className="bg-[var(--bg)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Launcher</th>
                <th className="py-2.5 px-3 font-medium">Platform</th>
                <th className="py-2.5 px-3 font-medium">Support</th>
                <th className="py-2.5 px-3 font-medium text-center">.mrpack</th>
                <th className="py-2.5 px-3 font-medium text-center">Isolated</th>
                <th className="py-2.5 px-3 font-medium text-center">CLI Launch</th>
                <th className="py-2.5 px-3 font-medium text-center">Direct Join</th>
                <th className="py-2.5 px-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {LAUNCHER_CAPABILITIES.map((cap) => (
                <tr key={cap.id} className="hover:bg-[var(--elevated)]/40">
                  <td className="py-2.5 px-3 font-medium text-[var(--text)] whitespace-nowrap">
                    <a
                      href={cap.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[var(--accent)]"
                    >
                      {cap.name}
                      <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
                    </a>
                  </td>
                  <td className="py-2.5 px-3 capitalize text-[var(--text-secondary)] whitespace-nowrap">
                    {cap.platform}
                  </td>
                  <td className="py-2.5 px-3 capitalize whitespace-nowrap">
                    <span
                      className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${
                        cap.supportLevel === 'primary' || cap.supportLevel === 'supported'
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {cap.supportLevel}
                    </span>
                  </td>
                  {[cap.mrpackImport, cap.isolatedInstances, cap.directLaunchCli, cap.directServerJoin].map((ok, i) => (
                    <td key={i} className="py-2.5 px-3 text-center">
                      {ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)] inline-block" aria-label="Supported" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 text-[var(--text-muted)] inline-block" aria-label="Guided / Manual only" />
                      )}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-[var(--text-secondary)] max-w-xs">{cap.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          GitHub Actions builds unsigned Windows (NSIS/MSI) and Android (APK) artifacts. Physical Windows and Android device gameplay checks remain required before declaring full automation complete.
        </p>
      </section>
    </div>
  );
};
