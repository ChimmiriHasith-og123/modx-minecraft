import { describe, expect, it } from 'vitest';
import { buildOgSkinRgba, OG_SKIN_SIZE } from '../src/lib/ogSkin.ts';
import {
  canShowSupportReminder,
  CREATOR_PROFILE,
  OG_EXPRESSIONS,
  SUPPORT_REMINDER_COOLDOWN_MS,
} from '../src/data/creator.ts';

describe('OG Developer Edition mascot & skin', () => {
  it('generates a valid 64x64 RGBA Minecraft skin buffer', () => {
    const rgba = buildOgSkinRgba();
    expect(OG_SKIN_SIZE).toBe(64);
    expect(rgba.byteLength).toBe(64 * 64 * 4);

    // Check head front center pixel (10, 12) is glowing golden eye #FFE2A0
    const eyeIdx = (12 * 64 + 10) * 4;
    expect(rgba[eyeIdx]).toBe(0xff);
    expect(rgba[eyeIdx + 1]).toBe(0xe2);
    expect(rgba[eyeIdx + 2]).toBe(0xa0);
    expect(rgba[eyeIdx + 3]).toBe(255);

    // Check unused transparent region (0, 0) remains transparent
    expect(rgba[3]).toBe(0);
  });

  it('includes all 12 core reference expressions', () => {
    const ids = OG_EXPRESSIONS.map((e) => e.id);
    for (const required of [
      'default',
      'happy',
      'excited',
      'thinking',
      'confused',
      'sleepy',
      'shocked',
      'cool',
      'annoyed',
      'celebrating',
      'sad',
      'waving',
    ]) {
      expect(ids).toContain(required);
    }
  });

  it('preserves approved factual creator profile entries', () => {
    expect(CREATOR_PROFILE.fullName).toBe('Hasith Chimmiri');
    expect(CREATOR_PROFILE.handle).toBe('CreativeOG123');
    const titles = CREATOR_PROFILE.approvedTimeline.map((t) => t.title);
    expect(titles).toContain('Build A Laptop Empire');
    expect(titles).toContain('Greenfield ISP Simulator');
    expect(titles).toContain('MODX');
  });
});

describe('Support reminder 14-day cooldown gating', () => {
  it('blocks reminders permanently when dismissed', () => {
    expect(
      canShowSupportReminder({
        dismissed: true,
        lastShownAt: null,
        nowMs: 1_000_000_000_000,
      })
    ).toBe(false);
  });

  it('allows first reminder when never shown and not dismissed', () => {
    expect(
      canShowSupportReminder({
        dismissed: false,
        lastShownAt: null,
        nowMs: 1_000_000_000_000,
      })
    ).toBe(true);
  });

  it('blocks within 14 days and allows once cooldown passes', () => {
    const base = Date.parse('2026-12-01T00:00:00.000Z');
    const iso = new Date(base).toISOString();
    expect(
      canShowSupportReminder({
        dismissed: false,
        lastShownAt: iso,
        nowMs: base + SUPPORT_REMINDER_COOLDOWN_MS - 1000,
      })
    ).toBe(false);
    expect(
      canShowSupportReminder({
        dismissed: false,
        lastShownAt: iso,
        nowMs: base + SUPPORT_REMINDER_COOLDOWN_MS,
      })
    ).toBe(true);
  });
});
