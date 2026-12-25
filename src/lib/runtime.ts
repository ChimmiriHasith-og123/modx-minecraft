import type { TargetPlatform } from '../../packages/core/index.ts';

export type ModxRuntimeMode = 'web' | 'desktop-native' | 'android-native';

const PREFERRED_LAUNCHER_KEY = 'modx.preferred-launcher.v1';

export function detectTargetPlatform(): TargetPlatform {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('win')) return 'windows';
  return 'other';
}

export function detectRuntimeMode(): ModxRuntimeMode {
  if (typeof window === 'undefined') return 'web';
  const hasTauri = '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>);
  if (!hasTauri) return 'web';
  return detectTargetPlatform() === 'android' ? 'android-native' : 'desktop-native';
}

export function loadPreferredLauncherId(platform: TargetPlatform = detectTargetPlatform()): string {
  try {
    const saved = localStorage.getItem(PREFERRED_LAUNCHER_KEY);
    if (saved) return saved;
  } catch {
    // ignore storage limits
  }
  return platform === 'android' ? 'mj-launcher' : 'sklauncher';
}

export function savePreferredLauncherId(launcherId: string): void {
  try {
    localStorage.setItem(PREFERRED_LAUNCHER_KEY, launcherId);
  } catch {
    // ignore storage limits
  }
}
