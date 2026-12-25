import React, { useEffect, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { playSound } from '../lib/sound.ts';
import { OgMascot } from './OgMascot.tsx';

/**
 * Optional 1.25s first-launch voxel-to-MODX startup sequence.
 * Skips automatically for returning users, reduced-motion, or performance mode.
 */
export const StartupIntro: React.FC = () => {
  const { hydrated, preferences, updatePreferences } = useWorkspace();
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<'assemble' | 'glow' | 'exit'>('assemble');

  useEffect(() => {
    if (!hydrated) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (preferences.introSeen || preferences.reducedMotion || prefersReduced || preferences.performanceMode === 'performance') {
      if (!preferences.introSeen) updatePreferences({ introSeen: true });
      return;
    }
    setVisible(true);
    playSound('startup');
    const t1 = window.setTimeout(() => setPhase('glow'), 420);
    const t2 = window.setTimeout(() => setPhase('exit'), 1020);
    const t3 = window.setTimeout(() => {
      setVisible(false);
      updatePreferences({ introSeen: true });
    }, 1260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [hydrated]);

  if (!visible) return null;

  const skip = () => {
    setVisible(false);
    updatePreferences({ introSeen: true });
  };

  return (
    <div
      role="status"
      aria-label="MODX starting"
      onClick={skip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--bg)] transition-opacity duration-200 ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center gap-4">
        {preferences.mascotEnabled && (
          <div
            className="transition-all duration-300"
            style={{
              opacity: phase === 'assemble' ? 0 : 1,
              transform: phase === 'assemble' ? 'translateY(8px) scale(0.92)' : 'translateY(0) scale(1)',
            }}
          >
            <OgMascot
              expression={phase === 'glow' ? 'waving' : 'default'}
              animation="idle"
              variant="bust"
              size={64}
              showSparkles={false}
            />
          </div>
        )}
        <div className="relative overflow-hidden rounded-xl p-1">
          <div className="flex items-center gap-3">
            <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
              <rect
                x="4"
                y="4"
                width="18"
                height="18"
                rx="3"
                fill="var(--text)"
                className="transition-all duration-300"
                style={{
                  transform: phase === 'assemble' ? 'translate(-4px, -4px) scale(0.85)' : 'translate(0, 0) scale(1)',
                  opacity: phase === 'assemble' ? 0.5 : 1,
                }}
              />
              <rect
                x="26"
                y="4"
                width="18"
                height="18"
                rx="3"
                fill="var(--accent)"
                className="transition-all duration-300"
                style={{
                  transform: phase === 'assemble' ? 'translate(4px, -4px) scale(0.85)' : 'translate(0, 0) scale(1)',
                  opacity: phase === 'assemble' ? 0.6 : 1,
                }}
              />
              <rect
                x="4"
                y="26"
                width="18"
                height="18"
                rx="3"
                fill="var(--text-muted)"
                className="transition-all duration-300"
                style={{
                  transform: phase === 'assemble' ? 'translate(-4px, 4px) scale(0.85)' : 'translate(0, 0) scale(1)',
                  opacity: phase === 'assemble' ? 0.45 : 0.9,
                }}
              />
              <rect
                x="26"
                y="26"
                width="18"
                height="18"
                rx="3"
                fill="var(--text)"
                className="transition-all duration-300"
                style={{
                  transform: phase === 'assemble' ? 'translate(4px, 4px) scale(0.85)' : 'translate(0, 0) scale(1)',
                  opacity: phase === 'assemble' ? 0.5 : 1,
                }}
              />
            </svg>
            <div className="text-4xl font-extrabold tracking-tight text-[var(--text)] select-none">
              MOD<span className="text-[var(--accent)]">X</span>
            </div>
          </div>
          {phase === 'glow' && (
            <div
              className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/25 to-transparent"
              style={{ animation: 'modx-sheen 450ms ease-out forwards' }}
            />
          )}
        </div>
        <p className="text-xs text-[var(--text-muted)] tracking-wide">
          Minecraft modding. Without limits.
        </p>
      </div>
      <button
        type="button"
        onClick={skip}
        className="mt-10 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
      >
        Click anywhere to skip
      </button>
    </div>
  );
};
