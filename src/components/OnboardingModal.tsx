import React, { useEffect, useState } from 'react';
import { Compass, Sparkles, Stethoscope, BookOpen, Users, X, ArrowRight } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button } from './UI.tsx';

const STEPS = [
  {
    icon: Compass,
    title: 'Discover across Modrinth & CurseForge',
    body: 'Browse verified mods, shaders, resource packs, and modpacks with live metadata, loader filtering, and cross-provider duplicate detection.',
  },
  {
    icon: Sparkles,
    title: 'Build packs with AI & deterministic safety',
    body: 'Describe the adventure you want. Every candidate is verified live and resolved through our backtracking dependency engine.',
  },
  {
    icon: BookOpen,
    title: 'Understand every mod with MODX Journey',
    body: 'Open How to Play guides, adaptive branching roadmaps, offline HTML guides, and optional vanilla datapack journals.',
  },
  {
    icon: Stethoscope,
    title: 'Diagnose crashes locally',
    body: 'Drop crash reports, .jar files, or .mrpack archives into MODX Doctor. Sensitive data is redacted before any optional AI review.',
  },
  {
    icon: Users,
    title: 'Play together across devices',
    body: 'Split shared gameplay mods cleanly for gaming PCs, low-end laptops, and Android Java launchers without removing required mods.',
  },
];

export const OnboardingModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { updatePreferences, setRoute } = useWorkspace();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        updatePreferences({ onboardingSkipped: true });
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, updatePreferences]);

  if (!open) return null;
  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          updatePreferences({ onboardingSkipped: true });
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl animate-modx-modal">
        <div className="flex items-start justify-between gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={() => {
              updatePreferences({ onboardingSkipped: true });
              onClose();
            }}
            className="text-[var(--text-muted)] hover:text-[var(--text)] p-1 rounded cursor-pointer"
            aria-label="Skip walkthrough"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] tabular-nums">
          Step {step + 1} of {STEPS.length}
        </div>
        <h2 id="onboarding-title" className="text-lg font-bold text-[var(--text)] mt-1">
          {current.title}
        </h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">{current.body}</p>

        <div className="mt-5 flex items-center gap-1.5">
          {STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Go to step ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === step ? 'w-7 bg-[var(--accent)]' : 'w-2 bg-[var(--border)]'
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              updatePreferences({ onboardingSkipped: true });
              onClose();
            }}
          >
            Skip tour
          </Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" size="sm" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (isLast) {
                  updatePreferences({ onboardingCompleted: true });
                  onClose();
                  setRoute('explore');
                } else {
                  setStep((s) => s + 1);
                }
              }}
            >
              {isLast ? 'Start exploring' : 'Next'}
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
