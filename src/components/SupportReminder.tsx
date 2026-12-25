import React from 'react';
import { Heart, MessageSquare, Share2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button } from './UI.tsx';

/**
 * Tasteful, optional, dismissible community support reminder card.
 * Shown ONLY after meaningful wins (export, conflict resolved, guide completed),
 * gated by a 14-day cooldown and permanent opt-out toggle.
 */
export const SupportReminder: React.FC<{
  open: boolean;
  reason?: string;
  onDismiss: () => void;
  onPermanentDismiss: () => void;
  onOpenFeedback: () => void;
}> = ({ open, reason, onDismiss, onPermanentDismiss, onOpenFeedback }) => {
  const { pushToast } = useWorkspace();
  if (!open) return null;

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.origin).then(
      () => pushToast('MODX link copied', 'success', 'Thanks for sharing MODX with other players.'),
      () => pushToast('Copy the URL from your browser bar to share.', 'info')
    );
  };

  return (
    <div
      role="region"
      aria-label="Support MODX"
      className="fixed bottom-16 md:bottom-5 left-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl animate-[modx-fade-in_180ms_ease-out]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <Heart className="w-4 h-4 text-[var(--accent)] shrink-0" />
          Enjoying MODX?
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss reminder"
          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
        {reason ?? 'MODX is free, local-first, and built independently.'} Sharing feedback or recommending it to a friend helps it grow.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={handleShare}>
          <Share2 className="w-3.5 h-3.5" />
          Share MODX
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            onDismiss();
            onOpenFeedback();
          }}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Feedback
        </Button>
      </div>
      <button
        type="button"
        onClick={onPermanentDismiss}
        className="mt-2.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] underline underline-offset-2 cursor-pointer"
      >
        Don&apos;t show support reminders again
      </button>
    </div>
  );
};
