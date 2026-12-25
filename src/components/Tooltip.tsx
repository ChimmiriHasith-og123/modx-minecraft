import React, { useEffect, useId, useRef, useState } from 'react';

interface TooltipProps {
  label: string;
  shortcut?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delayMs?: number;
  children: React.ReactElement;
  className?: string;
}

/**
 * Compact, accessible hover/focus tooltip that never blocks clicks or causes layout shifts.
 * Automatically suppressed on touch/coarse pointers and when label is empty.
 */
export const Tooltip: React.FC<TooltipProps> = ({
  label,
  shortcut,
  side = 'top',
  delayMs = 260,
  children,
  className = '',
}) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!label) return children;

  const isCoarsePointer = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  const show = (immediate = false) => {
    if (isCoarsePointer()) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (immediate) {
      setOpen(true);
    } else {
      timerRef.current = window.setTimeout(() => setOpen(true), delayMs);
    }
  };

  const hide = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setOpen(false);
  };

  const posClass = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-1.5',
    left: 'right-full top-1/2 -translate-y-1/2 mr-1.5',
    right: 'left-full top-1/2 -translate-y-1/2 ml-1.5',
  }[side];

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => show(false)}
      onMouseLeave={hide}
      onFocus={() => show(true)}
      onBlur={hide}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none absolute z-[80] ${posClass} inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text)] shadow-lg whitespace-nowrap animate-[modx-fade-in_110ms_ease-out]`}
        >
          <span>{label}</span>
          {shortcut && (
            <kbd className="rounded border border-[var(--border)] bg-[var(--bg)] px-1 py-px font-mono text-[10px] text-[var(--text-muted)]">
              {shortcut}
            </kbd>
          )}
        </span>
      )}
    </span>
  );
};
