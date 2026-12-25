export type SoundEvent =
  | 'tap'
  | 'hover'
  | 'navigate'
  | 'toggle'
  | 'panel'
  | 'panelClose'
  | 'addMod'
  | 'removeMod'
  | 'resolveSuccess'
  | 'packCreated'
  | 'downloadComplete'
  | 'error'
  | 'chapterComplete'
  | 'mascot'
  | 'ogBonk'
  | 'ogCrown'
  | 'ogCelebrate'
  | 'startup';

export type SoundCategory = 'ui' | 'actions' | 'notifications' | 'startup';

export interface SoundSettings {
  enabled: boolean; // Enabled by default for new installations
  hoverCues: boolean; // Subtle hover ticks with strict cooldown
  userConfigured?: boolean; // Tracks if user explicitly toggled sound preferences
  masterVolume: number; // 0..1 (default 0.25 = 25%)
  uiVolume: number; // 0..1
  notificationVolume: number; // 0..1
  categories: Record<SoundCategory, boolean>;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  enabled: true,
  hoverCues: true,
  userConfigured: false,
  masterVolume: 0.25,
  uiVolume: 0.72,
  notificationVolume: 0.85,
  categories: {
    ui: true,
    actions: true,
    notifications: true,
    startup: true,
  },
};

const EVENT_CATEGORY: Record<SoundEvent, SoundCategory> = {
  tap: 'ui',
  hover: 'ui',
  navigate: 'ui',
  toggle: 'ui',
  panel: 'ui',
  panelClose: 'ui',
  addMod: 'actions',
  removeMod: 'actions',
  resolveSuccess: 'notifications',
  packCreated: 'notifications',
  downloadComplete: 'notifications',
  error: 'notifications',
  chapterComplete: 'notifications',
  mascot: 'actions',
  ogBonk: 'actions',
  ogCrown: 'actions',
  ogCelebrate: 'notifications',
  startup: 'startup',
};

let sharedCtx: AudioContext | null = null;
let currentSettings: SoundSettings = DEFAULT_SOUND_SETTINGS;
const lastPlayed = new Map<string, number>();
let unlockListenersAttached = false;

export function syncSoundSettings(settings: SoundSettings) {
  currentSettings = settings;
}

export function isAudioReady(): boolean {
  return Boolean(sharedCtx && sharedCtx.state === 'running');
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Attaches one-time gesture listeners so Web Audio unlocks cleanly on the
 * user's first click, tap, or keypress without requiring a Settings visit.
 */
export function initAudioAutoUnlock(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;
  const unlock = () => {
    if (!currentSettings.enabled) return;
    getContext();
    if (sharedCtx && sharedCtx.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
  delay = 0
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, gainPeak), now + Math.min(0.012, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Plays an original, subtle Web Audio API synthesized gaming-interface cue.
 * Respects autoplay rules, mute preferences, reduced motion, and strict cooldowns.
 */
export function playSound(event: SoundEvent, forceSettings?: SoundSettings): boolean {
  const cfg = forceSettings ?? currentSettings;
  if (!cfg.enabled) return false;
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && event === 'startup') {
    return false;
  }

  const category = EVENT_CATEGORY[event];
  if (!cfg.categories[category]) return false;
  if (event === 'hover' && !cfg.hoverCues) return false;

  // Strict cooldowns prevent overlapping audio during rapid cursor sweeps
  const nowMs = Date.now();
  const prev = lastPlayed.get(event) ?? 0;
  const cooldownMs = event === 'hover' ? 120 : event === 'tap' ? 55 : 70;
  if (nowMs - prev < cooldownMs) return false;
  lastPlayed.set(event, nowMs);

  const volScale =
    cfg.masterVolume *
    (category === 'notifications' || category === 'startup' ? cfg.notificationVolume : cfg.uiVolume);
  if (volScale <= 0.005) return false;

  const ctx = getContext();
  if (!ctx) return false;

  try {
    switch (event) {
      case 'tap':
        playTone(ctx, 540, 410, 0.045, 0.16 * volScale, 'triangle');
        break;
      case 'hover':
        playTone(ctx, 740, 660, 0.022, 0.055 * volScale, 'sine');
        break;
      case 'navigate':
        playTone(ctx, 380, 510, 0.065, 0.12 * volScale, 'sine');
        break;
      case 'toggle':
        playTone(ctx, 620, 790, 0.04, 0.13 * volScale, 'triangle');
        break;
      case 'panel':
        playTone(ctx, 300, 420, 0.085, 0.11 * volScale, 'sine');
        break;
      case 'panelClose':
        playTone(ctx, 410, 290, 0.075, 0.1 * volScale, 'sine');
        break;
      case 'addMod':
        playTone(ctx, 523.25, 659.25, 0.075, 0.17 * volScale, 'triangle');
        playTone(ctx, 659.25, 783.99, 0.1, 0.14 * volScale, 'triangle', 0.055);
        break;
      case 'removeMod':
        playTone(ctx, 430, 290, 0.095, 0.13 * volScale, 'sine');
        break;
      case 'mascot':
        playTone(ctx, 587.33, 783.99, 0.065, 0.15 * volScale, 'triangle');
        playTone(ctx, 880, 987.77, 0.09, 0.12 * volScale, 'sine', 0.055);
        break;
      case 'ogBonk':
        playTone(ctx, 290, 120, 0.085, 0.2 * volScale, 'square');
        playTone(ctx, 480, 640, 0.07, 0.1 * volScale, 'triangle', 0.07);
        break;
      case 'ogCrown':
        playTone(ctx, 987.77, 1318.51, 0.07, 0.14 * volScale, 'sine');
        playTone(ctx, 1318.51, 1046.5, 0.09, 0.1 * volScale, 'triangle', 0.06);
        break;
      case 'ogCelebrate':
        playTone(ctx, 523.25, 523.25, 0.09, 0.15 * volScale, 'triangle');
        playTone(ctx, 659.25, 659.25, 0.09, 0.15 * volScale, 'triangle', 0.065);
        playTone(ctx, 783.99, 783.99, 0.09, 0.15 * volScale, 'triangle', 0.13);
        playTone(ctx, 1046.5, 1046.5, 0.22, 0.14 * volScale, 'sine', 0.2);
        break;
      case 'resolveSuccess':
        playTone(ctx, 523.25, 523.25, 0.1, 0.15 * volScale, 'triangle');
        playTone(ctx, 659.25, 659.25, 0.1, 0.15 * volScale, 'triangle', 0.07);
        playTone(ctx, 1046.5, 1046.5, 0.17, 0.13 * volScale, 'sine', 0.14);
        break;
      case 'packCreated':
        playTone(ctx, 392, 392, 0.11, 0.16 * volScale, 'triangle');
        playTone(ctx, 523.25, 523.25, 0.11, 0.16 * volScale, 'triangle', 0.08);
        playTone(ctx, 783.99, 783.99, 0.22, 0.15 * volScale, 'sine', 0.16);
        break;
      case 'downloadComplete':
        playTone(ctx, 698.46, 932.33, 0.12, 0.16 * volScale, 'sine');
        break;
      case 'error':
        playTone(ctx, 210, 165, 0.14, 0.16 * volScale, 'sawtooth');
        break;
      case 'chapterComplete':
        playTone(ctx, 587.33, 587.33, 0.11, 0.16 * volScale, 'triangle');
        playTone(ctx, 880, 880, 0.2, 0.14 * volScale, 'sine', 0.09);
        break;
      case 'startup':
        playTone(ctx, 261.63, 261.63, 0.24, 0.11 * volScale, 'triangle');
        playTone(ctx, 392.0, 392.0, 0.26, 0.1 * volScale, 'sine', 0.09);
        playTone(ctx, 523.25, 523.25, 0.38, 0.1 * volScale, 'sine', 0.18);
        break;
    }
    return true;
  } catch {
    return false;
  }
}
