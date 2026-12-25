import { describe, expect, it } from 'vitest';
import { DEFAULT_SOUND_SETTINGS, isAudioReady, playSound, syncSoundSettings } from '../src/lib/sound.ts';
import { DEFAULT_PREFERENCES } from '../src/lib/storage.ts';
import { CREATOR_PROFILE } from '../src/data/creator.ts';

describe('MODX v0.1.0-beta release checks', () => {
  it('enables subtle interface sounds by default at 25% master volume', () => {
    expect(DEFAULT_SOUND_SETTINGS.enabled).toBe(true);
    expect(DEFAULT_SOUND_SETTINGS.hoverCues).toBe(true);
    expect(DEFAULT_SOUND_SETTINGS.masterVolume).toBeCloseTo(0.25, 2);
    expect(DEFAULT_SOUND_SETTINGS.userConfigured).toBe(false);
  });

  it('is safe in non-browser Node environments (no AudioContext crash)', () => {
    expect(isAudioReady()).toBe(false);
    expect(() => syncSoundSettings({ ...DEFAULT_SOUND_SETTINGS, enabled: true })).not.toThrow();
    expect(playSound('hover')).toBe(false);
    expect(playSound('ogBonk')).toBe(false);
    expect(playSound('ogCrown')).toBe(false);
    expect(playSound('panelClose')).toBe(false);
  });

  it('initializes dismissible resume preference cleanly to null', () => {
    expect(DEFAULT_PREFERENCES.dismissedResumeId).toBeNull();
  });

  it('preserves required creator attribution (full name and handle)', () => {
    expect(CREATOR_PROFILE.fullName).toBe('Hasith Chimmiri');
    expect(CREATOR_PROFILE.handle).toBe('CreativeOG123');
    expect(CREATOR_PROFILE.approvedTimeline.length).toBeGreaterThanOrEqual(4);
  });
});
