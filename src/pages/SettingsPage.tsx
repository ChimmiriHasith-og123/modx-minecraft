import React, { useEffect, useState } from 'react';
import { RefreshCw, Download, Trash2, Volume2, Sparkles, Palette, Play, Compass, SlidersHorizontal, Heart, MessageSquare, User, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { clearModrinthCache, getProvidersStatus, type UnifiedProviderStatus } from '../lib/modrinthClient.ts';
import type { AccentThemeId, PerformanceMode } from '../lib/storage.ts';
import { triggerBlobDownload } from '../lib/format.ts';
import { VersionSelect } from '../components/VersionSelect.tsx';
import { playSound, type SoundCategory } from '../lib/sound.ts';
import type { ModLoader } from '../../packages/core/schemas.ts';
import { Button, ConfirmDialog } from '../components/UI.tsx';

const ACCENT_THEMES: Array<{ id: AccentThemeId; name: string; swatch: string; desc: string }> = [
  { id: 'emerald', name: 'Emerald', swatch: '#38D996', desc: 'Crisp signature green' },
  { id: 'overworld', name: 'Overworld', swatch: '#4ADE80', desc: 'Lush meadow plains' },
  { id: 'cherry-grove', name: 'Cherry Grove', swatch: '#F472B6', desc: 'Warm blossom pink' },
  { id: 'frost', name: 'Frost', swatch: '#38BDF8', desc: 'Glacial ice blue' },
  { id: 'nether', name: 'Nether', swatch: '#F97316', desc: 'Ember basalt orange' },
  { id: 'end', name: 'The End', swatch: '#A78BFA', desc: 'Chorus violet' },
  { id: 'deep-dark', name: 'Deep Dark', swatch: '#2DD4BF', desc: 'Sculk teal glow' },
  { id: 'autumn', name: 'Autumn', swatch: '#F59E0B', desc: 'Warm golden amber' },
  { id: 'midnight', name: 'Midnight', swatch: '#818CF8', desc: 'Deep indigo slate' },
];

export const SettingsPage: React.FC = () => {
  const {
    preferences,
    updatePreferences,
    setTheme,
    setAccentTheme,
    setOnboardingOpen,
    setFeedbackOpen,
    setRoute,
    exportWorkspaceJson,
    resetAllLocalData,
    pushToast,
  } = useWorkspace();

  const [status, setStatus] = useState<UnifiedProviderStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const checkProviders = async () => {
    setChecking(true);
    try {
      setStatus(await getProvidersStatus());
    } catch {
      setStatus({
        modrinth: { reachable: false, latencyMs: 0, rateLimitRemaining: null, rateLimitLimit: null, error: 'Server unreachable' },
        curseforge: { configured: false, reachable: false, latencyMs: 0, error: 'Server unreachable' },
        aiConfigured: false,
      });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkProviders();
  }, []);

  const updateSound = (patch: Partial<typeof preferences.sound>) => {
    updatePreferences({ sound: { ...preferences.sound, ...patch } });
  };

  const toggleSoundCat = (cat: SoundCategory) => {
    updatePreferences({
      sound: {
        ...preferences.sound,
        categories: {
          ...preferences.sound.categories,
          [cat]: !preferences.sound.categories[cat],
        },
      },
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Settings</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          All preferences stay locally in your browser. No account or subscription required.
        </p>
      </div>

      {/* Appearance & 9 Dynamic Themes */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-[var(--text)]">Appearance & Themes</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['dark', 'light', 'system'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={`px-4 py-2 text-xs font-medium rounded-md border capitalize cursor-pointer ${
                preferences.theme === t
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div>
          <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
            Dynamic biome accent theme
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ACCENT_THEMES.map((t) => {
              const active = preferences.accentTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAccentTheme(t.id)}
                  className={`p-2.5 rounded-lg border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg)] hover:border-[var(--border)]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span className="min-w-0">
                    <span className="text-xs font-semibold text-[var(--text)] block truncate">{t.name}</span>
                    <span className="text-[10px] text-[var(--text-muted)] block truncate">{t.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Performance mode
            </label>
            <select
              value={preferences.performanceMode}
              onChange={(e) => updatePreferences({ performanceMode: e.target.value as PerformanceMode })}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="cinematic">Cinematic (full motion & depth)</option>
              <option value="balanced">Balanced (recommended)</option>
              <option value="performance">Performance (minimal effects)</option>
            </select>
          </div>
          <div className="flex items-end pb-1.5">
            <label className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.reducedMotion}
                onChange={(e) => updatePreferences({ reducedMotion: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              Reduce interface motion
            </label>
          </div>
        </div>
      </section>

      {/* Optional Synthesized Sound System */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-base font-semibold text-[var(--text)]">Interface Sound Effects</h2>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={!preferences.sound.enabled}
            onClick={() => playSound('resolveSuccess', preferences.sound)}
          >
            <Play className="w-3.5 h-3.5" />
            Test sound
          </Button>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Original subtle Web Audio synthesized cues. Enabled by default at 25% master volume (unlocks on your first click or key press) and respects mute choices in the header.
        </p>

        <label className="flex items-center gap-2.5 text-sm text-[var(--text)] cursor-pointer">
          <input
            type="checkbox"
            checked={preferences.sound.enabled}
            onChange={(e) => updateSound({ enabled: e.target.checked, userConfigured: true })}
            className="accent-[var(--accent)]"
          />
          Enable interface sound effects
        </label>

        {preferences.sound.enabled && (
          <div className="space-y-4 pt-2 border-t border-[var(--border-subtle)]">
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="flex justify-between mb-1 text-[var(--text-secondary)]">
                  <span>Master volume</span>
                  <span className="font-mono">{Math.round(preferences.sound.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={preferences.sound.masterVolume}
                  onChange={(e) => updateSound({ masterVolume: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1 text-[var(--text-secondary)]">
                  <span>UI & navigation</span>
                  <span className="font-mono">{Math.round(preferences.sound.uiVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={preferences.sound.uiVolume}
                  onChange={(e) => updateSound({ uiVolume: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1 text-[var(--text-secondary)]">
                  <span>Notifications</span>
                  <span className="font-mono">{Math.round(preferences.sound.notificationVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={preferences.sound.notificationVolume}
                  onChange={(e) => updateSound({ notificationVolume: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
              {(
                [
                  { id: 'ui', label: 'UI clicks & panels' },
                  { id: 'actions', label: 'Mod add/remove & mascot' },
                  { id: 'notifications', label: 'Completion & errors' },
                  { id: 'startup', label: 'Startup chime' },
                ] as const
              ).map((c) => (
                <label key={c.id} className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.sound.categories[c.id]}
                    onChange={() => toggleSoundCat(c.id)}
                    className="accent-[var(--accent)]"
                  />
                  {c.label}
                </label>
              ))}
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.sound.hoverCues}
                  onChange={(e) => updateSound({ hoverCues: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Subtle hover ticks
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Interactions, Quick Previews & Mascot */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-[var(--text)]">Interactions, Density & Mascot</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm text-[var(--text-secondary)]">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.hoverPreviewsEnabled}
              onChange={(e) => updatePreferences({ hoverPreviewsEnabled: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Show quick preview cards on intentional hover
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.compactMode}
              onChange={(e) => updatePreferences({ compactMode: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Compact interface density
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.mascotEnabled}
              onChange={(e) => updatePreferences({ mascotEnabled: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Show OG mascot helpers &amp; intro cameo
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.mascotReduced}
              disabled={!preferences.mascotEnabled}
              onChange={(e) => updatePreferences({ mascotReduced: e.target.checked })}
              className="accent-[var(--accent)] disabled:opacity-50"
            />
            Pause idle mascot animations
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer sm:col-span-2">
            <input
              type="checkbox"
              checked={!preferences.supportRemindersDismissed}
              onChange={(e) => updatePreferences({ supportRemindersDismissed: !e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Allow occasional support reminders after successful exports (max once every 14 days)
          </label>
        </div>
      </section>

      {/* Personalization */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-[var(--text)]">Personalization (Local Profile)</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="pref-display-name" className="block text-xs text-[var(--text-secondary)] mb-1">
              Display name (optional)
            </label>
            <input
              id="pref-display-name"
              type="text"
              maxLength={40}
              value={preferences.displayName}
              onChange={(e) => updatePreferences({ displayName: e.target.value })}
              placeholder="Guest Player"
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>
          <div>
            <label htmlFor="pref-exp" className="block text-xs text-[var(--text-secondary)] mb-1">
              Modding experience
            </label>
            <select
              id="pref-exp"
              value={preferences.experienceLevel}
              onChange={(e) => updatePreferences({ experienceLevel: e.target.value as 'new' | 'experienced' })}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="new">New to modding</option>
              <option value="experienced">Experienced</option>
            </select>
          </div>
          <div>
            <label htmlFor="pref-play" className="block text-xs text-[var(--text-secondary)] mb-1">
              Usual play style
            </label>
            <select
              id="pref-play"
              value={preferences.playStyle}
              onChange={(e) => updatePreferences({ playStyle: e.target.value as 'solo' | 'multiplayer' })}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="solo">Solo worlds</option>
              <option value="multiplayer">Multiplayer servers</option>
            </select>
          </div>
        </div>
        <div className="pt-1">
          <div className="text-xs text-[var(--text-secondary)] mb-1.5">Favorite genres</div>
          <div className="flex flex-wrap gap-1.5">
            {['Performance', 'Vanilla+', 'Adventure', 'Tech', 'Magic', 'RPG', 'Horror', 'Building'].map((g) => {
              const active = preferences.gameplayGenres.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? preferences.gameplayGenres.filter((x) => x !== g)
                      : [...preferences.gameplayGenres, g];
                    updatePreferences({ gameplayGenres: next });
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Experience & Walkthrough */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-[var(--text)]">Intro & Walkthrough</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setOnboardingOpen(true)}>
            <Compass className="w-3.5 h-3.5" />
            Launch workspace tour
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              updatePreferences({ introSeen: false });
              pushToast('Startup intro enabled', 'info', 'Refresh the page to replay the 1.1s intro.');
            }}
          >
            Replay startup intro on next load
          </Button>
        </div>
      </section>

      {/* AI */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text)]">AI assistance</h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Ordinary mod search, dependency resolution, crash diagnosis, optimization advice, and .mrpack exports work completely without AI. AI planning runs server-side with zero client API keys.
        </p>
        <label className="flex items-center gap-2.5 text-sm text-[var(--text)] cursor-pointer">
          <input
            type="checkbox"
            checked={preferences.aiEnabled}
            onChange={(e) => updatePreferences({ aiEnabled: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Enable AI Builder, Guide Assistant & optional crash explanation
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={preferences.externalAiConsent}
            onChange={(e) => updatePreferences({ externalAiConsent: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Allow sending redacted crash logs to AI on request in MODX Doctor
        </label>
      </section>

      {/* Providers */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-semibold text-[var(--text)]">Providers</h2>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await clearModrinthCache();
                pushToast('Server metadata cache cleared', 'success');
                checkProviders();
              }}
            >
              Clear cache
            </Button>
            <Button size="sm" variant="secondary" loading={checking} onClick={checkProviders}>
              <RefreshCw className="w-3.5 h-3.5" />
              Check
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text)]">Modrinth API v2</div>
              <div className="text-[var(--text-muted)] mt-0.5 tabular-nums">
                {status?.modrinth
                  ? status.modrinth.reachable
                    ? `Reachable · ${status.modrinth.latencyMs}ms · Cache entries: ${status.modrinth.cacheEntries ?? 0}${
                        status.modrinth.rateLimitRemaining !== null
                          ? ` · Rate limit remaining: ${status.modrinth.rateLimitRemaining}/${status.modrinth.rateLimitLimit}`
                          : ''
                      }`
                    : `Unavailable: ${status.modrinth.error ?? 'Unknown error'}`
                  : 'Checking connectivity...'}
              </div>
            </div>
            <span className={`font-medium ${status?.modrinth.reachable ? 'text-[var(--accent)]' : 'text-[var(--error)]'}`}>
              {status?.modrinth.reachable ? 'Connected' : 'Offline / Error'}
            </span>
          </div>

          <div className="p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--text)]">CurseForge v1 API</div>
              <div className="text-[var(--text-muted)] mt-0.5">
                {status?.curseforge.configured
                  ? status.curseforge.reachable
                    ? `Configured & reachable · ${status.curseforge.latencyMs}ms`
                    : `Configured but unreachable: ${status.curseforge.error ?? 'Check server key'}`
                  : 'Server environment variable CURSEFORGE_API_KEY not configured.'}
              </div>
            </div>
            <span className={`font-medium ${status?.curseforge.reachable ? 'text-[var(--accent)]' : 'text-[var(--warning)]'}`}>
              {status?.curseforge.configured ? (status.curseforge.reachable ? 'Connected' : 'Error') : 'Unconfigured'}
            </span>
          </div>
        </div>
      </section>

      {/* Minecraft Defaults */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text)]">Minecraft defaults</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Default version</label>
            <VersionSelect
              value={preferences.defaultMcVersion}
              onChange={(v) => updatePreferences({ defaultMcVersion: v })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Default loader</label>
            <select
              value={preferences.defaultLoader}
              onChange={(e) => updatePreferences({ defaultLoader: e.target.value as ModLoader })}
              className="w-full h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            >
              <option value="fabric">Fabric</option>
              <option value="neoforge">NeoForge</option>
              <option value="forge">Forge</option>
              <option value="quilt">Quilt</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Default heap RAM (MB)</label>
            <input
              type="number"
              min={1024}
              max={32768}
              step={256}
              value={preferences.defaultAllocatedRamMB}
              onChange={(e) => updatePreferences({ defaultAllocatedRamMB: Number(e.target.value) || 4096 })}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Privacy & Recall Data */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text)]">Privacy & local data</h2>
        <label className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={preferences.recallEnabled}
            onChange={(e) => updatePreferences({ recallEnabled: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Record local Recall history (viewed/added mods & familiarity tags)
        </label>
        <p className="text-xs text-[var(--text-secondary)]">
          Telemetry and advertising are disabled by default. Export or wipe your IndexedDB workspace data anytime.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const blob = new Blob([exportWorkspaceJson()], { type: 'application/json' });
              triggerBlobDownload(blob, 'modx-workspace-backup.json');
              pushToast('Workspace backup exported', 'success');
            }}
          >
            <Download className="w-3.5 h-3.5" />
            Export local data
          </Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmReset(true)}>
            <Trash2 className="w-3.5 h-3.5" />
            Delete all local data
          </Button>
        </div>
      </section>

      {/* Account & Cloud Sync (Honest Status) */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-[var(--text)]">Account &amp; Cloud Sync</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          You are using <strong>Guest Local-First Mode</strong>. Every modpack, favorite, Recall note, and preference is
          stored privately in IndexedDB inside this browser. Remote authentication and cross-device cloud sync are not
          provisioned in this deployment, so MODX never fakes a signed-in session.
        </p>
        <div className="pt-1">
          <Button size="sm" variant="secondary" onClick={() => setRoute('auth')}>
            Open account &amp; sign-in status
          </Button>
        </div>
      </section>

      {/* About, Support & Credits */}
      <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <Heart className="w-4 h-4 text-[var(--accent)]" />
          About &amp; Support MODX
        </div>
        <p>Version 0.1.0-beta · Created by Hasith Chimmiri (CreativeOG123) · MIT License for original source code.</p>
        <p>
          MODX does not bypass Minecraft authentication or redistribute third-party mod JAR files. All downloads link to authorized provider endpoints.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="secondary" onClick={() => setRoute('about')}>
            About MODX
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setFeedbackOpen(true)}>
            <MessageSquare className="w-3.5 h-3.5" />
            Send feedback
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRoute('creator')}>
            <User className="w-3.5 h-3.5" />
            Meet the developer
          </Button>
        </div>
        <p className="text-[11px] text-[var(--text-muted)] pt-1">
          Psst: Try typing <span className="font-mono text-[var(--text)]">herobrine</span> in the Ctrl+K Command Palette.
        </p>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Delete all local MODX data?"
        description="This deletes every saved modpack, snapshot, favorite, Recall history, collection, search history, and download record stored in this browser."
        confirmLabel="Delete everything"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          await resetAllLocalData();
          setConfirmReset(false);
        }}
      />
    </div>
  );
};
