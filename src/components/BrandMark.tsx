import React from 'react';

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

export const ModxMarkIcon: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect width="32" height="32" rx="7" fill="var(--bg)" stroke="var(--border)" strokeWidth="1" />
    <path
      d="M7.5 8.5H12L16 12.5L20 8.5H24.5L18.2 15.2V16.8L24.5 23.5H20L16 19.5L12 23.5H7.5L13.8 16.8V15.2L7.5 8.5Z"
      fill="var(--accent)"
    />
    <path d="M14.2 16L16 14.2L17.8 16L16 17.8L14.2 16Z" fill="var(--bg)" />
  </svg>
);

export const BrandMark: React.FC<BrandMarkProps> = ({ compact = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
    <ModxMarkIcon size={26} />
    {!compact && (
      <span className="text-[17px] font-bold tracking-tight text-[var(--text)] leading-none">
        MOD<span className="text-[var(--accent)]">X</span>
      </span>
    )}
  </span>
);
