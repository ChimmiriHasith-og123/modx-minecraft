import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Square,
  Compass,
  Download,
  FileJson,
  FileCode2,
  PackageCheck,
  Eye,
  EyeOff,
  Sparkles,
  Loader2,
  AlertTriangle,
  Info,
  ArrowRight,
  GitBranch,
  ListChecks,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  buildAdaptiveJourneyChapters,
  buildPortableGuideBundle,
  buildVanillaDatapackFiles,
  detectPackEcosystem,
  exportOfflineHtmlGuide,
  getNextStepRecommendations,
  type GuideChapter,
} from '../../packages/core/knowledge.ts';
import { exportDatapackZipBlob } from '../../packages/core/exporters.ts';
import { triggerBlobDownload } from '../lib/format.ts';
import { Button, EmptyState } from '../components/UI.tsx';
import { playSound } from '../lib/sound.ts';

interface GuideAssistantReply {
  answer: string;
  uncertaintyNote?: string;
  suggestedSteps: string[];
  referencedMods: string[];
}

export const GuidePage: React.FC = () => {
  const {
    modpacks,
    selectedPack,
    selectPack,
    completedObjectives,
    toggleObjectiveCompleted,
    preferences,
    updatePreferences,
    setRoute,
    setCreatePackOpen,
    pushToast,
    recordDownload,
  } = useWorkspace();

  const [pathFilter, setPathFilter] = useState<'all' | GuideChapter['path']>('all');
  const [viewMode, setViewMode] = useState<'chapters' | 'map'>('chapters');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState<GuideAssistantReply | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [exportingDp, setExportingDp] = useState(false);

  const revealSpoilers = !preferences.guideSpoilerProtection;

  const chapters = useMemo(() => {
    if (!selectedPack) return [];
    return buildAdaptiveJourneyChapters(selectedPack);
  }, [selectedPack]);

  const ecosystem = useMemo(() => {
    if (!selectedPack) return { recipeViewers: [], questSystems: [], guideBooks: [] };
    return detectPackEcosystem(selectedPack.mods);
  }, [selectedPack]);

  const completedSet = useMemo(
    () => new Set(selectedPack ? completedObjectives[selectedPack.id] ?? [] : []),
    [selectedPack, completedObjectives]
  );

  const totalObjectives = chapters.reduce((sum, ch) => sum + ch.objectives.length, 0);
  const completedCount = chapters.reduce(
    (sum, ch) => sum + ch.objectives.filter((o) => completedSet.has(o.id)).length,
    0
  );
  const pct = totalObjectives > 0 ? Math.round((completedCount / totalObjectives) * 100) : 0;

  const nextSteps = useMemo(
    () => getNextStepRecommendations(chapters, completedSet, pathFilter === 'all' ? undefined : pathFilter),
    [chapters, completedSet, pathFilter]
  );

  const visibleChapters = useMemo(
    () => (pathFilter === 'all' ? chapters : chapters.filter((c) => c.path === pathFilter)),
    [chapters, pathFilter]
  );

  const uniquePaths = useMemo(
    () => Array.from(new Set(chapters.map((c) => c.path))),
    [chapters]
  );

  const handleExportJson = () => {
    if (!selectedPack) return;
    const bundle = buildPortableGuideBundle(selectedPack, Array.from(completedSet));
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const slug = selectedPack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack';
    const fileName = `${slug}.modx.guide.json`;
    triggerBlobDownload(blob, fileName);
    recordDownload({
      packId: selectedPack.id,
      packName: selectedPack.name,
      fileName,
      format: 'modx.guide.json',
      sizeBytes: blob.size,
      status: 'completed',
    });
    playSound('downloadComplete');
    pushToast(`Exported ${fileName}`, 'success');
  };

  const handleExportHtml = () => {
    if (!selectedPack) return;
    const bundle = buildPortableGuideBundle(selectedPack, Array.from(completedSet));
    const html = exportOfflineHtmlGuide(bundle);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const slug = selectedPack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack';
    const fileName = `${slug}-offline-guide.html`;
    triggerBlobDownload(blob, fileName);
    recordDownload({
      packId: selectedPack.id,
      packName: selectedPack.name,
      fileName,
      format: 'Offline HTML Guide',
      sizeBytes: blob.size,
      status: 'completed',
    });
    playSound('downloadComplete');
    pushToast(`Exported ${fileName}`, 'success');
  };

  const handleExportDatapack = async () => {
    if (!selectedPack) return;
    setExportingDp(true);
    try {
      const bundle = buildPortableGuideBundle(selectedPack, Array.from(completedSet));
      const files = buildVanillaDatapackFiles(bundle);
      const { blob, fileName } = await exportDatapackZipBlob(files, selectedPack.name);
      triggerBlobDownload(blob, fileName);
      recordDownload({
        packId: selectedPack.id,
        packName: selectedPack.name,
        fileName,
        format: 'Vanilla Datapack Guide (.zip)',
        sizeBytes: blob.size,
        status: 'completed',
      });
      playSound('downloadComplete');
      pushToast(`Exported ${fileName}`, 'success', 'Place inside saves/<world>/datapacks/');
    } catch (err) {
      playSound('error');
      pushToast('Datapack export failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setExportingDp(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPack || !question.trim()) return;
    setAsking(true);
    setAiError(null);
    setReply(null);
    try {
      const res = await fetch('/api/ai/guide-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          packName: selectedPack.name,
          minecraftVersion: selectedPack.minecraftVersion,
          loader: selectedPack.loader,
          level: preferences.guideLevel,
          spoilerProtection: preferences.guideSpoilerProtection,
          installedMods: selectedPack.mods.slice(0, 60).map((m) => ({
            title: m.title,
            slug: m.slug,
            categories: m.categories,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setReply(data as GuideAssistantReply);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach gameplay guide assistant.');
    } finally {
      setAsking(false);
    }
  };

  if (!selectedPack) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Guide & Journey</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Adaptive progression roadmaps, offline guides, and gameplay orientation for your modpacks.
          </p>
        </div>
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="No modpack selected"
          description="Create a modpack or generate one with AI Builder to unlock your adaptive progression guide and portable exports."
          action={
            <>
              <Button variant="primary" onClick={() => setCreatePackOpen(true)}>
                Create modpack
              </Button>
              <Button variant="secondary" onClick={() => setRoute('ai-builder')}>
                Open AI Builder
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            MODX Journey
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">
            {selectedPack.name} — Guide
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Minecraft {selectedPack.minecraftVersion} · {selectedPack.loader} · {selectedPack.mods.length} mod(s) · Manual progress checklist
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedPack.id}
            onChange={(e) => selectPack(e.target.value)}
            aria-label="Choose modpack for guide"
            className="h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
          >
            {modpacks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => updatePreferences({ guideSpoilerProtection: !preferences.guideSpoilerProtection })}
            className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {revealSpoilers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {revealSpoilers ? 'Spoilers visible' : 'Spoilers hidden'}
          </button>
          <button
            type="button"
            onClick={() =>
              updatePreferences({
                guideLevel: preferences.guideLevel === 'beginner' ? 'experienced' : 'beginner',
              })
            }
            className="h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
          >
            Level: {preferences.guideLevel === 'beginner' ? 'Beginner' : 'Experienced'}
          </button>
        </div>
      </div>

      {/* Progress & Exports Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-[var(--text)]">Manual Progression Checklist</span>
            <span className="font-mono text-xs text-[var(--accent)] tabular-nums">
              {completedCount}/{totalObjectives} ({pct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            Objectives are tracked manually in your browser. Automatic in-game advancement sync requires a native MODX Companion JAR (separate Gradle/Java build).
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Portable Exports
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={handleExportJson}>
              <FileJson className="w-3.5 h-3.5" />
              guide.json
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExportHtml}>
              <FileCode2 className="w-3.5 h-3.5" />
              Offline HTML
            </Button>
            <Button size="sm" variant="secondary" loading={exportingDp} onClick={handleExportDatapack}>
              <Download className="w-3.5 h-3.5" />
              Datapack
            </Button>
          </div>
        </div>
      </div>

      {/* Detected Ecosystem */}
      {(ecosystem.recipeViewers.length > 0 || ecosystem.questSystems.length > 0 || ecosystem.guideBooks.length > 0) && (
        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="font-semibold text-[var(--text)] inline-flex items-center gap-1.5">
            <PackageCheck className="w-4 h-4 text-[var(--accent)]" />
            Detected in-game helpers:
          </span>
          {ecosystem.recipeViewers.length > 0 && (
            <span className="text-[var(--text-secondary)]">Recipes: {ecosystem.recipeViewers.join(', ')}</span>
          )}
          {ecosystem.questSystems.length > 0 && (
            <span className="text-[var(--text-secondary)]">Quests: {ecosystem.questSystems.join(', ')}</span>
          )}
          {ecosystem.guideBooks.length > 0 && (
            <span className="text-[var(--text-secondary)]">Books: {ecosystem.guideBooks.join(', ')}</span>
          )}
        </div>
      )}

      {/* Main 2-column layout (mobile second-screen friendly) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6">
        <div className="space-y-4 min-w-0">
          {/* Path filters & view switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPathFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer border ${
                  pathFilter === 'all'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-secondary)]'
                }`}
              >
                All paths
              </button>
              {uniquePaths.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPathFilter(p)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer border ${
                    pathFilter === p
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant={viewMode === 'chapters' ? 'secondary' : 'ghost'} onClick={() => setViewMode('chapters')}>
                <ListChecks className="w-3.5 h-3.5" />
                Checklist
              </Button>
              <Button size="sm" variant={viewMode === 'map' ? 'secondary' : 'ghost'} onClick={() => setViewMode('map')}>
                <GitBranch className="w-3.5 h-3.5" />
                Path Map
              </Button>
            </div>
          </div>

          {viewMode === 'map' ? (
            <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto">
              <div className="flex items-stretch gap-4 min-w-[560px]">
                {visibleChapters.map((ch, idx) => {
                  const done = ch.objectives.filter((o) => completedSet.has(o.id)).length;
                  const complete = ch.objectives.length > 0 && done === ch.objectives.length;
                  return (
                    <React.Fragment key={ch.id}>
                      <div className={`flex-1 min-w-[170px] rounded-lg border p-3.5 ${complete ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30' : 'border-[var(--border-subtle)] bg-[var(--bg)]'}`}>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                          {ch.path}
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--text)] mt-1">{ch.title}</h3>
                        <p className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                          {done}/{ch.objectives.length} complete
                        </p>
                        {ch.prerequisites.length > 0 && (
                          <div className="mt-2 text-[10px] text-[var(--text-muted)]">
                            After: {ch.prerequisites.join(', ')}
                          </div>
                        )}
                      </div>
                      {idx < visibleChapters.length - 1 && (
                        <div className="flex items-center text-[var(--text-muted)] shrink-0">
                          <ArrowRight className="w-4 h-4" />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleChapters.map((ch) => {
                const isHiddenSpoiler = ch.spoiler && !revealSpoilers;
                return (
                  <section key={ch.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                          {ch.path} · Chapter {ch.order + 1}
                        </div>
                        <h2 className="text-base font-semibold text-[var(--text)] mt-0.5">
                          {isHiddenSpoiler ? 'Spoiler chapter (hidden)' : ch.title}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          {isHiddenSpoiler ? 'Toggle "Spoilers hidden" above to reveal this chapter.' : ch.summary}
                        </p>
                      </div>
                    </div>

                    {!isHiddenSpoiler && ch.beginnerTip && preferences.guideLevel === 'beginner' && (
                      <div className="p-2.5 rounded-md bg-[var(--accent-soft)]/50 border border-[var(--accent)]/25 text-xs text-[var(--text-secondary)]">
                        <strong className="text-[var(--text)]">Tip:</strong> {ch.beginnerTip}
                      </div>
                    )}

                    {!isHiddenSpoiler && (
                      <ul className="divide-y divide-[var(--border-subtle)]">
                        {ch.objectives.map((obj) => {
                          const done = completedSet.has(obj.id);
                          const objSpoiler = obj.spoiler && !revealSpoilers;
                          return (
                            <li key={obj.id} className="py-2.5 flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => toggleObjectiveCompleted(selectedPack.id, obj.id)}
                                className="mt-0.5 text-[var(--accent)] shrink-0 cursor-pointer"
                                aria-label={done ? `Mark ${obj.title} incomplete` : `Mark ${obj.title} complete`}
                              >
                                {done ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-[var(--text-muted)]" />}
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className={`text-sm font-medium ${done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}`}>
                                  {objSpoiler ? 'Hidden spoiler objective' : obj.title}
                                  {obj.optional && (
                                    <span className="ml-2 text-[11px] font-normal text-[var(--text-muted)]">(optional)</span>
                                  )}
                                </div>
                                {!objSpoiler && obj.description && (
                                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{obj.description}</p>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* Right rail: Next Step Helper + Grounded AI Gameplay Assistant */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Compass className="w-4 h-4 text-[var(--accent)]" />
              What should I do next?
            </div>
            {nextSteps.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                All objectives in this guide are checked off. Enjoy your world!
              </p>
            ) : (
              <ul className="space-y-2.5">
                {nextSteps.map((rec) => (
                  <li key={rec.objective.id} className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      {rec.chapterTitle}
                    </div>
                    <div className="text-xs font-medium text-[var(--text)]">{rec.objective.title}</div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{rec.reason}</p>
                    <button
                      type="button"
                      onClick={() => toggleObjectiveCompleted(selectedPack.id, rec.objective.id)}
                      className="text-[11px] text-[var(--accent)] hover:underline font-medium cursor-pointer"
                    >
                      Mark done
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              Gameplay Guide Assistant
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Grounded strictly in your installed mod list. Says when unsure instead of inventing recipes.
            </p>
            <form onSubmit={handleAsk} className="space-y-2">
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. How should I start with the tech or exploration mods in this pack?"
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] resize-none focus:outline-none focus:border-[var(--accent)]"
              />
              <Button type="submit" size="sm" variant="primary" className="w-full" loading={asking} disabled={!question.trim()}>
                {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Ask about this pack
              </Button>
            </form>

            {aiError && (
              <div className="p-2.5 rounded-md border border-[var(--warning)]/40 bg-[var(--warning-soft)] text-xs text-[var(--text-secondary)] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--warning)] shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            {reply && (
              <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] space-y-2 text-xs">
                <p className="text-[var(--text)] leading-relaxed">{reply.answer}</p>
                {reply.suggestedSteps.length > 0 && (
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                    {reply.suggestedSteps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                )}
                {reply.referencedMods.length > 0 && (
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Referenced: {reply.referencedMods.join(', ')}
                  </div>
                )}
                {reply.uncertaintyNote && (
                  <p className="text-[11px] text-[var(--text-muted)] italic">{reply.uncertaintyNote}</p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
