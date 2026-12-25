import React, { useMemo, useRef, useState } from 'react';
import {
  Stethoscope,
  Upload,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
  FileSearch,
  Download,
  Activity,
  BookOpen,
  ExternalLink,
} from 'lucide-react';
import {
  PERFORMANCE_KNOWLEDGE_BASE,
  diagnoseCrashLog,
  diagnoseServerPerformance,
  inspectJarMetadata,
  inspectMrpackArchive,
  parseSparkJsonReport,
  redactSensitiveLogData,
  type DiagnosticIssue,
  type ImportInspectionResult,
  type ServerPerformanceSample,
} from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { triggerBlobDownload } from '../lib/format.ts';
import { Button, ErrorBanner } from '../components/UI.tsx';

interface AiDiagnosis {
  summary: string;
  likelyCause: string;
  confidence: 'confirmed' | 'suspected';
  repairSteps: string[];
  modsToInspect: string[];
}

type DoctorTab = 'crash' | 'server' | 'guide';

export const DoctorPage: React.FC = () => {
  const { preferences, updatePreferences, pushToast } = useWorkspace();
  const [doctorTab, setDoctorTab] = useState<DoctorTab>('crash');
  const [logText, setLogText] = useState('');
  const [result, setResult] = useState<ReturnType<typeof diagnoseCrashLog> | null>(null);
  const [archiveInfo, setArchiveInfo] = useState<ImportInspectionResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDiagnosis, setAiDiagnosis] = useState<AiDiagnosis | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [acceptedRepairs, setAcceptedRepairs] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  // Server Doctor & Performance state (real user-supplied measurements only)
  const [sparkRawJson, setSparkRawJson] = useState('');
  const [sparkError, setSparkError] = useState<string | null>(null);
  const [sparkNotes, setSparkNotes] = useState<string[]>([]);
  const [serverSample, setServerSample] = useState<ServerPerformanceSample | null>(null);
  const [manualTps, setManualTps] = useState('');
  const [manualMspt, setManualMspt] = useState('');
  const [manualPing, setManualPing] = useState('');
  const [manualFps, setManualFps] = useState('');
  const [manualRamUsed, setManualRamUsed] = useState('');
  const [manualRamMax, setManualRamMax] = useState('');
  const [manualEntities, setManualEntities] = useState('');
  const [serverLogExcerpt, setServerLogExcerpt] = useState('');
  const [guideLevel, setGuideLevel] = useState<'beginner' | 'advanced'>('beginner');

  const serverDiagnosis = useMemo(() => {
    if (!serverSample) return [];
    return diagnoseServerPerformance(serverSample, serverLogExcerpt);
  }, [serverSample, serverLogExcerpt]);

  const handleParseSpark = () => {
    setSparkError(null);
    const parsed = parseSparkJsonReport(sparkRawJson);
    if (parsed.error || !parsed.sample) {
      setSparkError(parsed.error ?? 'Could not parse Spark JSON.');
      return;
    }
    setServerSample(parsed.sample);
    setSparkNotes(parsed.topNotes);
    pushToast('Parsed real Spark metadata metrics', 'success');
  };

  const handleAnalyzeManualMetrics = () => {
    const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
    const sample: ServerPerformanceSample = {
      source: 'manual',
      recordedAt: new Date().toISOString(),
      tps: num(manualTps),
      msptMedian: num(manualMspt),
      pingMs: num(manualPing),
      clientFps: num(manualFps),
      ramUsedMB: num(manualRamUsed),
      ramAllocatedMB: num(manualRamMax),
      entityCount: num(manualEntities),
    };
    const hasInput =
      Object.entries(sample).some(([k, v]) => k !== 'source' && k !== 'recordedAt' && typeof v === 'number' && !Number.isNaN(v)) ||
      serverLogExcerpt.trim().length > 0;
    if (!hasInput) {
      pushToast('Enter at least one measured metric or server log excerpt', 'warning');
      return;
    }
    setSparkError(null);
    setSparkNotes([]);
    setServerSample(sample);
  };

  const redaction = useMemo(() => redactSensitiveLogData(logText), [logText]);

  const handleAnalyze = () => {
    if (!logText.trim()) return;
    setAiDiagnosis(null);
    setAiError(null);
    const diag = diagnoseCrashLog(logText);
    setResult(diag);
    setAcceptedRepairs({});
  };

  const downloadReport = (fmt: 'md' | 'json') => {
    if (!result) return;
    if (fmt === 'json') {
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      triggerBlobDownload(blob, 'modx-doctor-report.json');
    } else {
      const lines = [
        '# MODX Doctor Diagnostic Report',
        '',
        `**Summary:** ${result.summary}`,
        result.detectedMcVersion ? `**Minecraft:** ${result.detectedMcVersion}` : '',
        result.detectedLoader ? `**Loader:** ${result.detectedLoader}` : '',
        result.detectedJava ? `**Java:** ${result.detectedJava}` : '',
        '',
        '## Detected Issues',
        ...result.issues.flatMap((issue) => [
          `### ${issue.title} (${issue.severity} / ${issue.confidence})`,
          issue.explanation,
          `- **Recommended repair:** ${issue.recommendedRepair}`,
          issue.evidence ? `\`\`\`\n${issue.evidence}\n\`\`\`` : '',
          '',
        ]),
      ].filter(Boolean);
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      triggerBlobDownload(blob, 'modx-doctor-report.md');
    }
    pushToast(`Downloaded diagnostic report (.${fmt})`, 'success');
  };

  const handleFileUpload = async (file: File) => {
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.jar')) {
        const inspected = await inspectJarMetadata(await file.arrayBuffer());
        setArchiveInfo(inspected);
        pushToast(`Inspected ${file.name} safely (no code executed)`, 'info');
        return;
      }
      if (lower.endsWith('.mrpack') || lower.endsWith('.zip')) {
        const inspected = await inspectMrpackArchive(await file.arrayBuffer());
        setArchiveInfo(inspected);
        pushToast(`Inspected ${file.name}`, 'info');
        return;
      }
      if (lower.endsWith('.json')) {
        setSparkRawJson(await file.text());
        setDoctorTab('server');
        pushToast('Loaded JSON into Server Doctor Spark importer', 'info');
        return;
      }
      const text = await file.text();
      setLogText(text.slice(0, 120_000));
      setResult(diagnoseCrashLog(text));
    } catch (err) {
      pushToast('File inspection failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleRunAiDiagnosis = async () => {
    if (!preferences.externalAiConsent || !logText.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          redactedLog: redaction.redactedText.slice(0, 18000),
          consentGranted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'AI crash diagnosis failed.');
      setAiDiagnosis(data.analysis as AiDiagnosis);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
    } finally {
      setAiLoading(false);
    }
  };

  const severityIcon = (sev: DiagnosticIssue['severity']) => {
    if (sev === 'critical') return <ShieldAlert className="w-4 h-4 text-[var(--error)] shrink-0 mt-0.5" />;
    if (sev === 'warning') return <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />;
    return <Info className="w-4 h-4 text-[var(--info)] shrink-0 mt-0.5" />;
  };

  return (
    <div
      className={`space-y-6 rounded-xl transition-colors ${draggingFile ? 'ring-2 ring-[var(--accent)] ring-offset-4 ring-offset-[var(--bg)]' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDraggingFile(true);
      }}
      onDragLeave={() => setDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingFile(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFileUpload(f);
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">MODX Doctor</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Crash log analysis, honest Server Doctor & Spark profiler parsing, and performance guide.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {doctorTab === 'crash' && result && (
            <>
              <Button variant="ghost" size="sm" onClick={() => downloadReport('md')}>
                <Download className="w-3.5 h-3.5" />
                Report .md
              </Button>
              <Button variant="ghost" size="sm" onClick={() => downloadReport('json')}>
                <Download className="w-3.5 h-3.5" />
                .json
              </Button>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".log,.txt,.jar,.mrpack,.zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
              e.target.value = '';
            }}
          />
          <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Load log, .jar, .mrpack, or Spark JSON
          </Button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)]">
        {[
          { id: 'crash' as const, label: 'Crash Logs', icon: Stethoscope },
          { id: 'server' as const, label: 'Server Doctor & Performance', icon: Activity },
          { id: 'guide' as const, label: 'Performance Guide', icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setDoctorTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                doctorTab === t.id
                  ? 'border-[var(--accent)] text-[var(--text)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Server Doctor & Performance Tab */}
      {doctorTab === 'server' && (
        <div className="space-y-4">
          <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text)]">Import Real Spark Profile Metadata (?raw=1 JSON)</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  MODX never fabricates live server TPS/MSPT/CPU readings. Paste JSON from <code className="font-mono">spark.lucko.me/&lt;id&gt;?raw=1</code> or drop the file anywhere on this page.
                </p>
              </div>
            </div>
            <textarea
              rows={5}
              value={sparkRawJson}
              onChange={(e) => setSparkRawJson(e.target.value)}
              placeholder='{"metadata": {"platformStatistics": {"tps": {"last1m": 18.2}, "mspt": {"last1m": {"median": 42, "percentile95th": 61}}}}}'
              className="w-full p-3 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            {sparkError && <p className="text-xs text-[var(--error)]">{sparkError}</p>}
            <div className="flex justify-end">
              <Button variant="primary" size="sm" disabled={!sparkRawJson.trim()} onClick={handleParseSpark}>
                Parse Spark JSON
              </Button>
            </div>
          </div>

          <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text)]">Manual Measured Metrics & Server Log Clue</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Enter only numbers you actually measured (leave unknown fields blank).
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'TPS (0–20)', val: manualTps, set: setManualTps, ph: 'e.g. 16.5' },
                { label: 'MSPT (ms)', val: manualMspt, set: setManualMspt, ph: 'e.g. 58' },
                { label: 'Ping (ms)', val: manualPing, set: setManualPing, ph: 'e.g. 180' },
                { label: 'Client FPS', val: manualFps, set: setManualFps, ph: 'e.g. 24' },
                { label: 'RAM Used (MB)', val: manualRamUsed, set: setManualRamUsed, ph: 'e.g. 2800' },
                { label: 'RAM Max (MB)', val: manualRamMax, set: setManualRamMax, ph: 'e.g. 3072' },
                { label: 'Entities', val: manualEntities, set: setManualEntities, ph: 'e.g. 1150' },
              ].map((field) => (
                <div key={field.label}>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">{field.label}</label>
                  <input
                    type="number"
                    value={field.val}
                    onChange={(e) => field.set(e.target.value)}
                    placeholder={field.ph}
                    className="w-full h-8 px-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] tabular-nums"
                  />
                </div>
              ))}
            </div>
            <textarea
              rows={3}
              value={serverLogExcerpt}
              onChange={(e) => setServerLogExcerpt(e.target.value)}
              placeholder='Optional server log snippet (e.g. "Can&apos;t keep up! Is the server overloaded? Running 3412ms behind...")'
              className="w-full p-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)] placeholder:text-[var(--text-muted)]"
            />
            <div className="flex justify-end">
              <Button variant="secondary" size="sm" onClick={handleAnalyzeManualMetrics}>
                <Activity className="w-3.5 h-3.5" />
                Analyze measured metrics
              </Button>
            </div>
          </div>

          {serverSample && (
            <div className="space-y-4">
              {/* Honest SVG Visual Comparison (ONLY shown for real supplied metrics) */}
              {(serverSample.tps !== undefined || serverSample.msptMedian !== undefined || serverSample.msptP95 !== undefined) && (
                <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
                  <div className="text-xs font-semibold text-[var(--text)]">
                    Measured Tick Summary ({serverSample.source})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    {serverSample.tps !== undefined && (
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-[var(--text-muted)]">TPS (Target 20.0)</span>
                          <span className="font-mono font-semibold text-[var(--text)]">{serverSample.tps}</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[var(--bg)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${serverSample.tps >= 18.5 ? 'bg-[var(--accent)]' : serverSample.tps >= 14 ? 'bg-[var(--warning)]' : 'bg-[var(--error)]'}`}
                            style={{ width: `${Math.min(100, Math.max(0, (serverSample.tps / 20) * 100))}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {(serverSample.msptP95 ?? serverSample.msptMedian) !== undefined && (
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-[var(--text-muted)]">
                            MSPT {serverSample.msptP95 !== undefined ? '(p95)' : '(median)'} vs 50 ms budget
                          </span>
                          <span className="font-mono font-semibold text-[var(--text)]">
                            {serverSample.msptP95 ?? serverSample.msptMedian} ms
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[var(--bg)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${(serverSample.msptP95 ?? serverSample.msptMedian ?? 0) <= 45 ? 'bg-[var(--accent)]' : (serverSample.msptP95 ?? serverSample.msptMedian ?? 0) <= 60 ? 'bg-[var(--warning)]' : 'bg-[var(--error)]'}`}
                            style={{ width: `${Math.min(100, Math.max(0, ((serverSample.msptP95 ?? serverSample.msptMedian ?? 0) / 100) * 100))}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {sparkNotes.length > 0 && (
                <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] text-xs text-[var(--text-secondary)] space-y-1">
                  {sparkNotes.map((n, i) => (
                    <p key={i}>• {n}</p>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                {serverDiagnosis.map((item) => (
                  <div key={item.id} className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                      <span className="text-[11px] text-[var(--text-muted)] capitalize">
                        {item.severity} · {item.confidence}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[var(--text-muted)]">{item.evidence}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{item.likelyCause}</p>
                    {item.investigationSteps.length > 0 && (
                      <ul className="list-disc list-inside text-xs text-[var(--text-secondary)] space-y-0.5">
                        {item.investigationSteps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    )}
                    {item.safeChanges.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                        <div className="text-[11px] font-semibold text-[var(--text)]">Safe changes & tradeoffs:</div>
                        {item.safeChanges.map((c, i) => (
                          <div key={i} className="text-xs text-[var(--text-secondary)]">
                            • <strong className="text-[var(--text)]">{c.action}</strong> — {c.tradeoff}
                          </div>
                        ))}
                      </div>
                    )}
                    <a
                      href={item.docRef.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline pt-1"
                    >
                      {item.docRef.label} <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Performance Guide Tab */}
      {doctorTab === 'guide' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-secondary)]">
              Clear explanations of what actually slows Minecraft down — client vs server vs network.
            </p>
            <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setGuideLevel('beginner')}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${guideLevel === 'beginner' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}
              >
                Beginner
              </button>
              <button
                type="button"
                onClick={() => setGuideLevel('advanced')}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${guideLevel === 'advanced' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}
              >
                Advanced
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PERFORMANCE_KNOWLEDGE_BASE.map((entry) => (
              <div key={entry.id} className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text)]">{entry.metric}</h3>
                  <span className="text-[10px] font-mono text-[var(--accent)] shrink-0">{entry.healthyTarget}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {guideLevel === 'beginner' ? entry.beginnerSummary : entry.advancedDetail}
                </p>
                <a
                  href={entry.docUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)]"
                >
                  Official documentation <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Input Surface (Crash Logs tab) */}
      {doctorTab === 'crash' && (
      <>
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="doctor-log" className="text-xs font-medium text-[var(--text-secondary)]">
            Paste crash report, latest.log, or debug.log
          </label>
          {logText && (
            <button
              type="button"
              onClick={() => {
                setLogText('');
                setResult(null);
                setAiDiagnosis(null);
              }}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        <textarea
          id="doctor-log"
          rows={8}
          value={logText}
          onChange={(e) => setLogText(e.target.value)}
          placeholder="Paste Minecraft crash report or Fabric/Forge/NeoForge log output here..."
          className="w-full p-3 rounded-md border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-muted)]">
            {logText
              ? `Privacy guard ready: ${redaction.redactionCount} sensitive item(s) automatically redacted${
                  redaction.categories.length ? ` (${redaction.categories.join(', ')})` : ''
                }.`
              : 'Usernames, filesystem paths, IPs, and tokens are redacted before any optional AI review.'}
          </div>
          <Button variant="primary" size="sm" disabled={!logText.trim()} onClick={handleAnalyze}>
            <Stethoscope className="w-3.5 h-3.5" />
            Diagnose locally
          </Button>
        </div>
      </section>

      {/* Safe JAR / Archive Inspection Result */}
      {archiveInfo && (
        <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-[var(--accent)]" />
              Archive metadata inspection ({archiveInfo.format})
            </h2>
            <button
              type="button"
              onClick={() => setArchiveInfo(null)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Inspected safely without executing archive code.
            {archiveInfo.loaderHint && ` Loader: ${archiveInfo.loaderHint}.`}
            {archiveInfo.minecraftVersionHint && ` Minecraft: ${archiveInfo.minecraftVersionHint}.`}
          </p>
          {archiveInfo.errors.map((e, i) => (
            <p key={i} className="text-xs text-[var(--error)]">{e}</p>
          ))}
          {archiveInfo.warnings.map((w, i) => (
            <p key={i} className="text-xs text-[var(--warning)]">{w}</p>
          ))}
          {archiveInfo.items.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-md bg-[var(--bg)]">
              {archiveInfo.items.slice(0, 30).map((item, idx) => (
                <div key={idx} className="p-2.5 text-xs">
                  <div className="font-medium text-[var(--text)]">
                    {item.titleHint}{' '}
                    {item.versionHint && <span className="font-mono text-[var(--text-muted)]">{item.versionHint}</span>}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    ID: {item.identifier}
                    {item.rawDependencies?.length ? ` · Depends on: ${item.rawDependencies.join(', ')}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Deterministic Diagnostic Results */}
      {result && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-[var(--text)]">{result.summary}</span>
            <span className="text-xs text-[var(--text-muted)] font-mono">
              {result.detectedMcVersion ? `MC ${result.detectedMcVersion}` : ''}
              {result.detectedLoader ? ` · ${result.detectedLoader}` : ''}
              {result.detectedJava ? ` · Java ${result.detectedJava}` : ''}
            </span>
          </div>

          <div className="space-y-3">
            {result.issues.map((issue) => (
              <div
                key={issue.id}
                className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  {severityIcon(issue.severity)}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text)]">{issue.title}</h3>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {issue.category} · {issue.confidence}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {issue.explanation}
                    </p>
                    {issue.evidence && (
                      <pre className="mt-2 p-2 rounded bg-[var(--bg)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)] overflow-x-auto">
                        {issue.evidence}
                      </pre>
                    )}
                    <div className="mt-2.5 flex items-start justify-between gap-3">
                      <div className="text-xs text-[var(--text)]">
                        <strong>Recommended repair:</strong> {issue.recommendedRepair}
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(acceptedRepairs[issue.id])}
                          onChange={(e) =>
                            setAcceptedRepairs((prev) => ({ ...prev, [issue.id]: e.target.checked }))
                          }
                          className="accent-[var(--accent)]"
                        />
                        {acceptedRepairs[issue.id] ? 'Planned' : 'Accept step'}
                      </label>
                    </div>
                    {issue.alternativeRepair && (
                      <div className="mt-1 text-xs text-[var(--text-secondary)]">
                        <strong>Alternative:</strong> {issue.alternativeRepair}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Optional Consent-Gated AI Deep Analysis */}
          {preferences.aiEnabled && (
            <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                    Optional AI explanation (redacted excerpt)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Requires your explicit consent before sending the redacted log excerpt to Gemini.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={aiLoading}
                  disabled={!preferences.externalAiConsent}
                  onClick={handleRunAiDiagnosis}
                >
                  Run AI review
                </Button>
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.externalAiConsent}
                  onChange={(e) => updatePreferences({ externalAiConsent: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                I consent to sending the redacted log excerpt for external AI crash explanation.
              </label>
              {aiError && <ErrorBanner message={aiError} onRetry={handleRunAiDiagnosis} />}
              {aiDiagnosis && (
                <div className="p-3.5 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] space-y-2 text-xs">
                  <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {aiDiagnosis.summary} ({aiDiagnosis.confidence})
                  </div>
                  <p className="text-[var(--text-secondary)]">{aiDiagnosis.likelyCause}</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                    {aiDiagnosis.repairSteps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      </>
      )}
    </div>
  );
};
