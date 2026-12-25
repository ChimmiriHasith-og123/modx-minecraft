import React from 'react';
import { Download, CheckCircle2, XCircle, ExternalLink, ShieldCheck, Minus } from 'lucide-react';
import { LAUNCHER_CAPABILITIES } from '../../packages/core/index.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatBytes, formatRelativeDate } from '../lib/format.ts';
import { Button, EmptyState } from '../components/UI.tsx';

export const DownloadsPage: React.FC = () => {
  const { downloadHistory, setRoute } = useWorkspace();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Downloads & Exports</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Real browser-generated archives, MODX Connect desktop info, and documented launcher capabilities.
        </p>
      </div>

      {/* MODX Connect Desktop Companion Card */}
      <section className="p-5 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)]/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text)]">MODX Connect (Desktop Companion)</h2>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
              Experimental Alpha · Unsigned · Windows
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Lightweight Tauri 2 + Rust companion that validates <code className="font-mono">.modx.json</code> and <code className="font-mono">.mrpack</code> manifests, checks SHA hashes, caches mods across packs, runs Installation Doctor, and bridges Prism Launcher. Your browser cannot detect whether Connect is installed; when unavailable, standard <code className="font-mono">.mrpack</code> exports always work directly in supported launchers.
          </p>
          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            Source workspace lives in <code className="font-mono">apps/modx-connect</code>. Build via the GitHub Actions workflow <code className="font-mono">modx-connect.yml</code>. Unsigned builds are clearly labeled.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setRoute('modpacks')} className="shrink-0">
          Open My Modpacks
        </Button>
      </section>

      {downloadHistory.length === 0 ? (
        <EmptyState
          icon={<Download className="w-5 h-5" />}
          title="No exports recorded yet"
          description="Export a .mrpack archive, lockfile, or server manifest from MODX Studio or Sync to see it here."
          action={
            <Button variant="primary" size="sm" onClick={() => setRoute('modpacks')}>
              Open Studio
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                <th className="py-2.5 px-4 font-medium">File</th>
                <th className="py-2.5 px-4 font-medium">Pack</th>
                <th className="py-2.5 px-4 font-medium">Format</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Size</th>
                <th className="py-2.5 px-4 font-medium text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {downloadHistory.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--elevated)]/40">
                  <td className="py-3 px-4 font-mono text-[var(--text)]">{item.fileName}</td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">{item.packName ?? '—'}</td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">{item.format}</td>
                  <td className="py-3 px-4">
                    {item.status === 'completed' ? (
                      <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--error)]">
                        <XCircle className="w-3.5 h-3.5" /> Failed
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[var(--text-secondary)]">
                    {formatBytes(item.sizeBytes)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-[var(--text-muted)]">
                    {formatRelativeDate(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Documented Launcher Capability Registry */}
      <section className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--text)]">Launcher capability registry</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            MODX keeps Minecraft ownership and authentication strictly inside your chosen launcher.
          </p>
        </div>
        <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)]">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead className="bg-[var(--bg)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Launcher</th>
                <th className="py-2.5 px-3 font-medium">Platform</th>
                <th className="py-2.5 px-3 font-medium">Support</th>
                <th className="py-2.5 px-3 font-medium text-center">.mrpack</th>
                <th className="py-2.5 px-3 font-medium text-center">Isolated</th>
                <th className="py-2.5 px-3 font-medium text-center">CLI Launch</th>
                <th className="py-2.5 px-3 font-medium text-center">Direct Join</th>
                <th className="py-2.5 px-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {LAUNCHER_CAPABILITIES.map((cap) => (
                <tr key={cap.id} className="hover:bg-[var(--elevated)]/40">
                  <td className="py-2.5 px-3 font-medium text-[var(--text)] whitespace-nowrap">
                    <a
                      href={cap.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[var(--accent)]"
                    >
                      {cap.name}
                      <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
                    </a>
                  </td>
                  <td className="py-2.5 px-3 capitalize text-[var(--text-secondary)] whitespace-nowrap">
                    {cap.platform}
                  </td>
                  <td className="py-2.5 px-3 capitalize whitespace-nowrap">
                    <span
                      className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${
                        cap.supportLevel === 'primary'
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : cap.supportLevel === 'supported'
                          ? 'bg-[var(--surface)] border border-[var(--accent)]/40 text-[var(--text)]'
                          : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {cap.supportLevel}
                    </span>
                  </td>
                  {[cap.mrpackImport, cap.isolatedInstances, cap.directLaunchCli, cap.directServerJoin].map((ok, i) => (
                    <td key={i} className="py-2.5 px-3 text-center">
                      {ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)] inline-block" aria-label="Supported" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 text-[var(--text-muted)] inline-block" aria-label="Guided / Manual only" />
                      )}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-[var(--text-secondary)] max-w-xs">{cap.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          Browsers cannot directly access launcher folders or launch Java. MODX Connect bridges only documented Windows paths after explicit user approval. Android launchers receive manual scoped-storage guides only (no Android APK is claimed).
        </p>
      </section>
    </div>
  );
};

