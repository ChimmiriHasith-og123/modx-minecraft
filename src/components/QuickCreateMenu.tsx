import React, { useEffect, useRef, useState } from 'react';
import { PackagePlus, Sparkles, Upload, Server, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { playSound } from '../lib/sound.ts';

interface QuickCreateMenuProps {
  compact?: boolean;
}

export const QuickCreateMenu: React.FC<QuickCreateMenuProps> = ({ compact = false }) => {
  const { setCreatePackOpen, setCreatePackKind, setRoute } = useWorkspace();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const actions = [
    {
      label: 'Custom modpack',
      detail: 'Start empty with name, MC version & loader',
      icon: PackagePlus,
      onClick: () => {
        setCreatePackKind('singleplayer');
        setCreatePackOpen(true);
      },
    },
    {
      label: 'AI-generated modpack',
      detail: 'Plan a verified pack from your prompt',
      icon: Sparkles,
      onClick: () => setRoute('ai-builder'),
    },
    {
      label: 'Import existing modpack',
      detail: 'Inspect .mrpack, .zip, .json, or mod list',
      icon: Upload,
      onClick: () => setRoute('modpacks'),
    },
    {
      label: 'Multiplayer server project',
      detail: 'Client + server split & hosting profile',
      icon: Server,
      onClick: () => {
        setCreatePackKind('multiplayer');
        setCreatePackOpen(true);
      },
    },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          playSound('tap');
          setOpen((v) => !v);
        }}
        aria-label="Create new project"
        aria-expanded={open}
        className={
          compact
            ? 'flex sm:hidden h-9 w-9 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer'
            : 'hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Plus className="w-3.5 h-3.5" />
        {!compact && <span>New</span>}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-2xl z-[var(--z-dropdown)] overflow-hidden animate-[modx-fade-in_120ms_ease-out]"
        >
          <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Create project
          </div>
          <div className="p-1.5 space-y-0.5">
            {actions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    playSound('tap');
                    setOpen(false);
                    item.onClick();
                  }}
                  className="w-full px-2.5 py-2 rounded-md flex items-start gap-2.5 text-left hover:bg-[var(--elevated)] transition-colors cursor-pointer"
                >
                  <span className="mt-0.5 h-7 w-7 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-[var(--text)]">{item.label}</span>
                    <span className="block text-[11px] text-[var(--text-muted)] leading-snug">
                      {item.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
