import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Code2,
  Crown,
  Compass,
  Sparkles,
  MessageSquare,
  Headphones,
  PartyPopper,
  RotateCw,
  Zap,
} from 'lucide-react';
import { CREATOR_PROFILE, OG_DIALOGUE } from '../data/creator.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { OgMascot, type OgAnimation, type OgExpression } from '../components/OgMascot.tsx';
import { OgDeveloperDesk } from '../components/OgDeveloperDesk.tsx';
import { OgShowcase } from '../components/OgShowcase.tsx';
import { FeedbackModal } from '../components/FeedbackModal.tsx';
import { Button } from '../components/UI.tsx';
import { playSound } from '../lib/sound.ts';

const INTRO_SESSION_KEY = 'modx:creatorIntroSeen';

const AMBIENT_DOTS = [
  { left: '8%', top: '18%', size: 4, color: '#A56AEF', delay: '0s' },
  { left: '22%', top: '72%', size: 3, color: '#F6CA66', delay: '0.4s' },
  { left: '46%', top: '14%', size: 3, color: '#C69AF9', delay: '0.9s' },
  { left: '68%', top: '82%', size: 4, color: '#A56AEF', delay: '1.2s' },
  { left: '84%', top: '26%', size: 3, color: '#F6CA66', delay: '0.6s' },
  { left: '92%', top: '64%', size: 4, color: '#C69AF9', delay: '1.5s' },
];

/**
 * Dedicated, non-intrusive /creator route.
 * Purple/gold accents stay strictly inside .creator-accent-scope so MODX remains emerald.
 */
export const CreatorPage: React.FC = () => {
  const { setRoute, returnFromCreator, preferences } = useWorkspace();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [showConceptArt, setShowConceptArt] = useState(false);
  const [quipIndex, setQuipIndex] = useState(0);
  const [gagState, setGagState] = useState<{ expr: OgExpression; anim: OgAnimation; note?: string }>({
    expr: 'waving',
    anim: 'idle',
  });
  const [introMode, setIntroMode] = useState<'none' | 'short' | 'full'>('none');

  // Decide session-aware cinematic emerald -> purple/gold intro
  useEffect(() => {
    const prefersReduced =
      preferences.reducedMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (prefersReduced) {
      setIntroMode('none');
      return;
    }

    let seen = false;
    try {
      seen = sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      seen = true;
    }

    const mode: 'full' | 'short' = seen ? 'short' : 'full';
    const duration = mode === 'full' ? 1400 : 350;
    setIntroMode(mode);
    const timer = window.setTimeout(() => setIntroMode('none'), duration);
    return () => window.clearTimeout(timer);
  }, [preferences.reducedMotion]);

  // Exact <title>, OpenGraph metadata, and Person + ProfilePage JSON-LD
  useEffect(() => {
    const pageTitle = `${CREATOR_PROFILE.fullName} (${CREATOR_PROFILE.handle}) — Creator & Developer of MODX`;
    document.title = pageTitle;

    const descText = `Meet ${CREATOR_PROFILE.fullName} (${CREATOR_PROFILE.handle}), Creator & Lead Developer of MODX, and explore the official OG Developer Edition mascot.`;
    const metaDesc = document.querySelector('meta[name="description"]');
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDesc = document.querySelector('meta[property="og:description"]');

    const prevDesc = metaDesc?.getAttribute('content') ?? null;
    const prevOgTitle = ogTitle?.getAttribute('content') ?? null;
    const prevOgDesc = ogDesc?.getAttribute('content') ?? null;

    metaDesc?.setAttribute('content', descText);
    ogTitle?.setAttribute('content', pageTitle);
    ogDesc?.setAttribute('content', descText);

    const ldScript = document.createElement('script');
    ldScript.type = 'application/ld+json';
    ldScript.id = 'modx-creator-jsonld';
    ldScript.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      name: pageTitle,
      mainEntity: {
        '@type': 'Person',
        name: CREATOR_PROFILE.fullName,
        alternateName: CREATOR_PROFILE.handle,
        jobTitle: 'Creator & Lead Developer of MODX',
        description: CREATOR_PROFILE.bio,
      },
    });
    document.head.appendChild(ldScript);

    return () => {
      if (prevDesc && metaDesc) metaDesc.setAttribute('content', prevDesc);
      if (prevOgTitle && ogTitle) ogTitle.setAttribute('content', prevOgTitle);
      if (prevOgDesc && ogDesc) ogDesc.setAttribute('content', prevOgDesc);
      ldScript.remove();
    };
  }, []);

  const cycleQuip = () => {
    setQuipIndex((i) => (i + 1) % OG_DIALOGUE.creator.length);
  };

  const triggerGag = (type: 'bonk' | 'crown' | 'tumble' | 'adjust' | 'celebrate') => {
    if (type === 'bonk') {
      playSound('ogBonk');
      setGagState({ expr: 'shocked', anim: 'bonk', note: 'Bonk! That crown rattled!' });
    } else if (type === 'crown') {
      playSound('ogCrown');
      setGagState({ expr: 'excited', anim: 'catch-crown', note: 'Whoa — caught it just in time!' });
    } else if (type === 'tumble') {
      playSound('ogBonk');
      setGagState({ expr: 'confused', anim: 'tumble', note: 'Okay okay, still got it!' });
    } else if (type === 'adjust') {
      playSound('mascot');
      setGagState({ expr: 'cool', anim: 'adjust', note: 'Headphones locked in. Ready to ship.' });
    } else {
      playSound('ogCelebrate');
      setGagState({ expr: 'celebrating', anim: 'jump', note: 'Zero broken builds. Celebrate!' });
    }
    window.setTimeout(() => {
      setGagState({ expr: 'waving', anim: 'idle' });
    }, 1500);
  };

  const levelTone = (level: string) => {
    switch (level) {
      case 'Applied in projects':
        return 'text-[#E8D5FF] bg-[#A56AEF]/20 border-[#A56AEF]/40';
      case 'Practicing':
        return 'text-[#F6CA66] bg-[#F6CA66]/15 border-[#F6CA66]/35';
      case 'Learning':
        return 'text-[var(--text-secondary)] bg-[var(--elevated)] border-[var(--border)]';
      default:
        return 'text-[var(--text-muted)] bg-[var(--bg)] border-[var(--border-subtle)]';
    }
  };

  const showParticles = !preferences.reducedMotion && preferences.performanceMode !== 'performance';

  return (
    <div className="creator-accent-scope relative space-y-8 max-w-5xl">
      {/* Short skippable cinematic emerald -> purple/gold transition (never blocks loading) */}
      {introMode !== 'none' && (
        <div
          role="dialog"
          aria-label="Creator page entrance animation"
          className={`fixed inset-0 z-[var(--z-intro)] flex flex-col items-center justify-center p-6 text-center transition-opacity ${
            introMode === 'short' ? 'duration-300' : 'duration-500'
          }`}
          style={{
            background:
              introMode === 'full'
                ? 'radial-gradient(circle at 50% 42%, rgba(165,106,239,0.28), rgba(20,16,28,0.98) 58%, rgba(10,16,14,0.99) 100%)'
                : 'rgba(18,14,26,0.72)',
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-60"
          >
            <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-[#38D996]/25 to-[#A56AEF]/30 animate-[og-creator-sweep_900ms_ease-out_forwards]" />
          </div>

          {introMode === 'full' ? (
            <div className="relative z-10 flex flex-col items-center gap-3">
              <div className="animate-[og-drop-bounce_620ms_cubic-bezier(0.22,1,0.36,1)_both]">
                <OgMascot
                  expression="celebrating"
                  animation="catch-crown"
                  variant="full"
                  size={156}
                  showRing
                  showSparkles
                  forceShow
                />
              </div>
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[#F6CA66]">
                {CREATOR_PROFILE.handle}
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {CREATOR_PROFILE.fullName}
              </div>
              <div className="text-xs text-[#D8B8FF]">Creator &amp; Lead Developer of MODX</div>
            </div>
          ) : (
            <div className="relative z-10 flex items-center gap-2 text-sm font-medium text-[#E8D5FF]">
              <Crown className="w-4 h-4 text-[#F6CA66]" />
              <span>Opening Creator Corner…</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIntroMode('none')}
            className="relative z-10 mt-6 px-3.5 py-1.5 rounded-md border border-white/20 bg-black/40 text-xs text-white/90 hover:bg-black/60 cursor-pointer"
          >
            Skip intro
          </button>
        </div>
      )}

      {/* Top return bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button size="sm" variant="secondary" onClick={returnFromCreator}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to MODX
        </Button>
        <div className="text-xs text-[var(--text-muted)]">
          Creator Corner · Separate from main MODX workflows
        </div>
      </div>

      {/* Hero Profile */}
      <section className="relative overflow-hidden rounded-xl border border-[#A56AEF]/35 bg-[#14101C] p-6 sm:p-8 text-[#F5F1FA]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#A56AEF]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#F6CA66]/10 blur-3xl"
        />
        {showParticles && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {AMBIENT_DOTS.map((dot, idx) => (
              <span
                key={idx}
                className="absolute rounded-full opacity-45 animate-pulse"
                style={{
                  left: dot.left,
                  top: dot.top,
                  width: dot.size,
                  height: dot.size,
                  backgroundColor: dot.color,
                  animationDelay: dot.delay,
                  animationDuration: '3.2s',
                }}
              />
            ))}
          </div>
        )}

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-8 space-y-3">
            <div className="inline-flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-[#F6CA66]">
                <Crown className="w-3.5 h-3.5" />
                <span>{CREATOR_PROFILE.handle}</span>
              </span>
              <span aria-hidden="true" className="text-[#6F5B94]">·</span>
              <span className="text-[#E8D5FF]">Creator &amp; Lead Developer of MODX</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white text-balance">
              {CREATOR_PROFILE.fullName}
            </h1>
            <p className="text-sm text-[#C69AF9] font-medium">{CREATOR_PROFILE.title}</p>
            <p className="text-sm text-[#D6CBE6] leading-relaxed max-w-2xl">
              {CREATOR_PROFILE.bio}
            </p>
            <p className="text-xs text-[#A598BC] italic leading-relaxed max-w-2xl">
              &ldquo;{CREATOR_PROFILE.philosophy}&rdquo;
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button size="sm" variant="primary" onClick={() => setRoute('about')}>
                <Compass className="w-3.5 h-3.5" />
                About MODX
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="!bg-[#20182E] !border-[#A56AEF]/40 !text-[#E8D5FF] hover:!bg-[#2C2040]"
                onClick={() => setFeedbackOpen(true)}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Share feedback
              </Button>
            </div>
          </div>

          <div className="md:col-span-4 flex flex-col items-center justify-center">
            <OgMascot
              expression={gagState.expr}
              animation={gagState.anim}
              variant="full"
              size={168}
              interactive
              followCursor
              showRing
              showSparkles
              forceShow
              onClick={cycleQuip}
              onCrownClick={() => triggerGag('crown')}
            />
            <button
              type="button"
              onClick={cycleQuip}
              className="mt-2 max-w-[240px] rounded-lg border border-[#A56AEF]/30 bg-[#1F172C]/90 px-3 py-1.5 text-[11px] text-[#E8D5FF] text-center hover:border-[#A56AEF]/60 transition-colors cursor-pointer"
            >
              {gagState.note ?? OG_DIALOGUE.creator[quipIndex]}
            </button>
          </div>
        </div>

        {/* Funny OG Interaction Bar */}
        <div className="relative z-10 mt-6 pt-4 border-t border-[#A56AEF]/20 flex flex-wrap items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-[#A598BC] mr-1">
            Play with OG:
          </span>
          <button
            type="button"
            onClick={() => triggerGag('bonk')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#A56AEF]/30 bg-[#20182E] text-xs text-[#E8D5FF] hover:bg-[#2C2040] cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-[#F6CA66]" />
            Bonk
          </button>
          <button
            type="button"
            onClick={() => triggerGag('crown')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#A56AEF]/30 bg-[#20182E] text-xs text-[#E8D5FF] hover:bg-[#2C2040] cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5 text-[#F6CA66]" />
            Catch crown
          </button>
          <button
            type="button"
            onClick={() => triggerGag('tumble')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#A56AEF]/30 bg-[#20182E] text-xs text-[#E8D5FF] hover:bg-[#2C2040] cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5 text-[#C69AF9]" />
            Tumble
          </button>
          <button
            type="button"
            onClick={() => triggerGag('adjust')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#A56AEF]/30 bg-[#20182E] text-xs text-[#E8D5FF] hover:bg-[#2C2040] cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5 text-[#C69AF9]" />
            Headphones
          </button>
          <button
            type="button"
            onClick={() => triggerGag('celebrate')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#A56AEF]/30 bg-[#20182E] text-xs text-[#E8D5FF] hover:bg-[#2C2040] cursor-pointer"
          >
            <PartyPopper className="w-3.5 h-3.5 text-[#F6CA66]" />
            Celebrate
          </button>
        </div>
      </section>

      {/* Development Journey Timeline */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text)]">Development Journey</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Milestones along the way, focused on what was explored and built rather than arbitrary dates.
          </p>
        </div>
        <div className="relative pl-5 space-y-4 border-l border-[#A56AEF]/35">
          {CREATOR_PROFILE.approvedTimeline.map((entry) => (
            <div
              key={entry.id}
              className="relative modx-list-hover rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
            >
              <span
                aria-hidden="true"
                className={`absolute -left-[25px] top-5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg)] ${
                  entry.status === 'Active' ? 'bg-[#F6CA66]' : 'bg-[#A56AEF]'
                }`}
              />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)]">{entry.title}</h3>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {entry.stageLabel} · {entry.category} · {entry.status}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                {entry.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Projects Showcase */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text)]">Selected Projects</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Apps, simulations, and prototypes exploring systems design and player UX.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CREATOR_PROFILE.projects.map((proj) => (
            <div
              key={proj.id}
              className="modx-card-hover rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#A56AEF]">{proj.subtitle}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">{proj.status}</span>
                </div>
                <h3 className="text-base font-semibold text-[var(--text)] mt-1">{proj.title}</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                  {proj.description}
                </p>
              </div>
              <div className="space-y-3">
                <div className="text-[11px] text-[var(--text-muted)]">{proj.focus.join(' · ')}</div>
                {proj.linkRoute && (
                  <Button size="sm" variant="secondary" onClick={() => setRoute(proj.linkRoute!)}>
                    Open MODX
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Technical Interests */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#A56AEF]" />
            Technical Interests
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Categorized by how they are currently used — without fabricated percentage scores.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CREATOR_PROFILE.technicalInterests.map((item) => (
            <div
              key={item.name}
              className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)]">{item.name}</h3>
              </div>
              <div>
                <span className={`inline-block text-[11px] px-2 py-0.5 rounded border font-medium ${levelTone(item.level)}`}>
                  {item.level}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive OG Developer Desk */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[var(--text)]">Interactive Developer Desk</h2>
        <OgDeveloperDesk />
      </section>

      {/* Full OG Mascot Showcase + 64x64 Skin */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F6CA66]" />
              OG — Developer Edition
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Interactive SVG character rig, expression library, and downloadable 64×64 Minecraft skin.
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setShowConceptArt((s) => !s)}>
            {showConceptArt ? 'Hide concept sheets' : 'View reference concept sheets'}
          </Button>
        </div>

        <OgShowcase />

        {showConceptArt && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <figure className="rounded-lg border border-[var(--border-subtle)] bg-[#14101C] p-3">
              <img
                src="/assets/aistudio/image_48d1fa51.png"
                alt="OG Developer Edition full body design concept"
                loading="lazy"
                className="w-full h-64 object-contain rounded"
              />
              <figcaption className="text-[11px] text-[#C69AF9] mt-2 text-center">
                Full-body Developer Edition reference concept
              </figcaption>
            </figure>
            <figure className="rounded-lg border border-[var(--border-subtle)] bg-[#14101C] p-3">
              <img
                src="/assets/aistudio/image_796b3f3c.png"
                alt="OG expression sheet part 1"
                loading="lazy"
                className="w-full h-64 object-contain rounded"
              />
              <figcaption className="text-[11px] text-[#C69AF9] mt-2 text-center">
                Expression sheet (Default, Happy, Excited, Thinking, Confused, Sleepy)
              </figcaption>
            </figure>
            <figure className="rounded-lg border border-[var(--border-subtle)] bg-[#14101C] p-3 md:col-span-2">
              <img
                src="/assets/aistudio/image_408a55fd.png"
                alt="OG expression sheet part 2"
                loading="lazy"
                className="w-full max-h-72 object-contain rounded mx-auto"
              />
              <figcaption className="text-[11px] text-[#C69AF9] mt-2 text-center">
                Expression sheet (Shocked, Cool, Annoyed, Celebrating, Sad, Waving)
              </figcaption>
            </figure>
          </div>
        )}
      </section>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
};
