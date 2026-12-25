import React, { useEffect, useState } from 'react';
import { X, Copy, Download, MessageSquare, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { triggerBlobDownload } from '../lib/format.ts';
import { Button } from './UI.tsx';

type FeedbackCategory = 'bug' | 'feature' | 'ui' | 'compatibility' | 'docs';

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ open, onClose }) => {
  const { route, selectedPack, preferences, pushToast } = useWorkspace();
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const diagnosticBlock = includeDiagnostics
    ? [
        '---',
        '### Redacted Environment Summary (Local Preview)',
        `- Route: /${route}`,
        `- Theme: ${preferences.theme} (${preferences.accentTheme})`,
        `- Performance mode: ${preferences.performanceMode}`,
        `- Active pack loader/version: ${
          selectedPack ? `${selectedPack.loader} · MC ${selectedPack.minecraftVersion} (${selectedPack.mods.length} mods)` : 'None selected'
        }`,
        `- Viewport: ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown'}`,
        '- Credentials / personal logs: Excluded',
      ].join('\n')
    : '';

  const markdownReport = [
    `## [${category.toUpperCase()}] ${title.trim() || 'Untitled feedback'}`,
    '',
    details.trim() || '_Add reproduction steps or details here._',
    '',
    diagnosticBlock,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = () => {
    navigator.clipboard?.writeText(markdownReport).then(
      () => pushToast('Feedback report copied', 'success', 'Paste it into a GitHub issue or message.'),
      () => pushToast('Unable to copy automatically', 'warning', 'Use Download Markdown instead.')
    );
  };

  const handleDownload = () => {
    const blob = new Blob([markdownReport], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, `modx-feedback-${category}.md`);
    pushToast('Feedback report downloaded', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modx-feedback-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-2xl animate-modx-modal space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h2 id="modx-feedback-title" className="text-base font-semibold text-[var(--text)]">
                Send Feedback
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Nothing is ever uploaded automatically. Review and copy or save your report.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback dialog"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'bug', label: 'Bug report' },
              { id: 'feature', label: 'Feature idea' },
              { id: 'ui', label: 'UI / UX' },
              { id: 'compatibility', label: 'Compatibility' },
              { id: 'docs', label: 'Docs' },
            ] as Array<{ id: FeedbackCategory; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`px-3 py-1.5 text-xs rounded-md border transition-colors cursor-pointer ${
                category === item.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="fb-title" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Summary
            </label>
            <input
              id="fb-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short description of the issue or idea"
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>
          <div>
            <label htmlFor="fb-details" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Details
            </label>
            <textarea
              id="fb-details"
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Steps to reproduce, expected behavior, or suggestion details..."
              className="w-full p-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] resize-y"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={includeDiagnostics}
            onChange={(e) => setIncludeDiagnostics(e.target.checked)}
            className="mt-0.5 accent-[var(--accent)]"
          />
          <span>
            <span className="font-medium text-[var(--text)] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
              Attach redacted environment summary
            </span>
            <span className="block text-[11px] text-[var(--text-muted)]">
              Includes active route, theme, viewport, and pack loader/MC version. Never includes secrets or full logs.
            </span>
          </span>
        </label>

        {includeDiagnostics && (
          <pre className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg)] p-3 text-[11px] font-mono text-[var(--text-secondary)] overflow-x-auto whitespace-pre-wrap">
            {diagnosticBlock}
          </pre>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" variant="secondary" onClick={handleDownload}>
            <Download className="w-3.5 h-3.5" />
            Download .md
          </Button>
          <Button size="sm" variant="primary" onClick={handleCopy}>
            <Copy className="w-3.5 h-3.5" />
            Copy report
          </Button>
        </div>
      </div>
    </div>
  );
};
