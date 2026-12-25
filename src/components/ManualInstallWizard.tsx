import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FolderTree,
  Monitor,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  LAUNCHER_CAPABILITIES,
  buildManualInstallGuide,
  type Modpack,
} from '../../packages/core/index.ts';

const PREF_KEY = 'modx.install-wizard.prefs.v1';

function loadPrefs(): { platform: 'windows' | 'android'; launcherId: string } {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return { platform: 'windows', launcherId: 'sklauncher' };
    const parsed = JSON.parse(raw) as { platform?: 'windows' | 'android'; launcherId?: string };
    return {
      platform: parsed.platform === 'android' ? 'android' : 'windows',
      launcherId: parsed.launcherId || (parsed.platform === 'android' ? 'pojavlauncher' : 'sklauncher'),
    };
  } catch {
    return { platform: 'windows', launcherId: 'sklauncher' };
  }
}

export const ManualInstallWizard: React.FC<{
  pack: Modpack;
  defaultTarget?: 'client' | 'server';
}> = ({ pack, defaultTarget = 'client' }) => {
  const initial = useMemo(() => loadPrefs(), []);
  const [platform, setPlatform] = useState<'windows' | 'android'>(initial.platform);
  const [launcherId, setLauncherId] = useState<string>(initial.launcherId);
  const [target, setTarget] = useState<'client' | 'server'>(defaultTarget);
  const [instanceMode, setInstanceMode] = useState<'new' | 'existing'>('new');
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const availableLaunchers = useMemo(
    () =>
      LAUNCHER_CAPABILITIES.filter((c) =>
        platform === 'android'
          ? c.platform === 'android'
          : c.platform === 'windows' || c.platform === 'cross-platform'
      ),
    [platform]
  );

  const effectiveLauncherId = availableLaunchers.some((c) => c.id === launcherId)
    ? launcherId
    : availableLaunchers[0]?.id ?? 'sklauncher';

  const guide = useMemo(
    () =>
      buildManualInstallGuide(pack, {
        platform,
        launcherId: effectiveLauncherId,
        target,
        instanceMode,
      }),
    [pack, platform, effectiveLauncherId, target, instanceMode]
  );

  const savePrefs = (nextPlatform: 'windows' | 'android', nextLauncher: string) => {
    try {
      localStorage.setItem(
        PREF_KEY,
        JSON.stringify({ platform: nextPlatform, launcherId: nextLauncher })
      );
    } catch {
      // ignore storage restrictions
    }
  };

  const handlePlatformChange = (next: 'windows' | 'android') => {
    setPlatform(next);
    const nextLauncher = next === 'android' ? 'pojavlauncher' : 'sklauncher';
    setLauncherId(nextLauncher);
    setCheckedSteps({});
    savePrefs(next, nextLauncher);
  };

  const handleLauncherChange = (id: string) => {
    setLauncherId(id);
    setCheckedSteps({});
    savePrefs(platform, id);
  };

  const copyValue = (val: string, idx: number) => {
    navigator.clipboard?.writeText(val);
    setCopiedIdx(idx);
    window.setTimeout(() => setCopiedIdx(null), 1600);
  };

  const completedCount = guide.steps.filter((_, i) => checkedSteps[i]).length;

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text)]">{guide.title}</h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Java {guide.requiredJavaMajor}+ required · {completedCount}/{guide.steps.length} steps checked
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handlePlatformChange('windows')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
              platform === 'windows'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Windows
          </button>
          <button
            type="button"
            onClick={() => handlePlatformChange('android')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
              platform === 'android'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Android
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] text-[var(--text-muted)] mb-1">Launcher</label>
          <select
            value={effectiveLauncherId}
            onChange={(e) => handleLauncherChange(e.target.value)}
            className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            {availableLaunchers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.supportLevel})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[var(--text-muted)] mb-1">Target</label>
          <select
            value={target}
            onChange={(e) => {
              setTarget(e.target.value as 'client' | 'server');
              setCheckedSteps({});
            }}
            className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="client">Client (play solo / join)</option>
            <option value="server">Dedicated server</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[var(--text-muted)] mb-1">Instance mode</label>
          <select
            value={instanceMode}
            onChange={(e) => {
              setInstanceMode(e.target.value as 'new' | 'existing');
              setCheckedSteps({});
            }}
            className="w-full h-8 px-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            <option value="new">New isolated instance</option>
            <option value="existing">Update existing instance</option>
          </select>
        </div>
      </div>

      {/* Copyable Paths */}
      <div className="space-y-1.5">
        {guide.copyablePaths.map((item, idx) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--text-muted)]">{item.label}</div>
              <div className="font-mono text-[var(--text)] truncate" title={item.value}>
                {item.value}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyValue(item.value, idx)}
              className="shrink-0 h-7 px-2 rounded border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer inline-flex items-center gap-1"
              aria-label={`Copy ${item.label}`}
            >
              {copiedIdx === idx ? (
                <Check className="w-3 h-3 text-[var(--accent)]" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>
          </div>
        ))}
      </div>

      {/* Interactive Checklist Steps */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[var(--text)]">Step-by-step checklist</div>
        {guide.steps.map((step, i) => {
          const done = Boolean(checkedSteps[i]);
          return (
            <label
              key={i}
              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                done
                  ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]/20 text-[var(--text-muted)] line-through'
                  : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-secondary)]'
              }`}
            >
              <input
                type="checkbox"
                checked={done}
                onChange={(e) =>
                  setCheckedSteps((prev) => ({ ...prev, [i]: e.target.checked }))
                }
                className="mt-0.5 accent-[var(--accent)] shrink-0"
              />
              <span>
                <span className="font-semibold text-[var(--text)] mr-1">{i + 1}.</span>
                {step}
              </span>
            </label>
          );
        })}
      </div>

      {/* Visual Folder Tree */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text)] mb-1.5">
          <FolderTree className="w-3.5 h-3.5 text-[var(--accent)]" />
          Expected folder structure
        </div>
        <pre className="font-mono text-[11px] text-[var(--text-secondary)] overflow-x-auto leading-relaxed">
          {guide.folderTree.join('\n')}
        </pre>
      </div>

      {/* Safety + Troubleshooting */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
        <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-1">
          <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
            World preservation & safety
          </div>
          {guide.safetyNotes.map((n, i) => (
            <p key={i} className="text-[var(--text-secondary)] flex items-start gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-[var(--accent)] shrink-0 mt-0.5" />
              <span>{n}</span>
            </p>
          ))}
        </div>
        <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-1">
          <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)]" />
            Quick troubleshooting
          </div>
          {guide.troubleshooting.map((t, i) => (
            <p key={i} className="text-[var(--text-secondary)]">
              • {t}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
};
