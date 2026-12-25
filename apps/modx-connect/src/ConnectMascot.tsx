import React from 'react';

export type MascotMood = 'idle' | 'working' | 'happy' | 'warning';

export const ConnectMascot: React.FC<{ mood?: MascotMood; size?: number }> = ({
  mood = 'idle',
  size = 44,
}) => {
  const glowColor =
    mood === 'happy'
      ? '#38D996'
      : mood === 'warning'
      ? '#F59E0B'
      : mood === 'working'
      ? '#A56AEF'
      : '#38D996';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label={`OG mascot (${mood})`}
      className="shrink-0"
    >
      <circle cx="32" cy="34" r="24" fill={glowColor} opacity="0.12" />
      {/* Floating Crown */}
      <path
        d="M23 13L26 7L32 11L38 7L41 13H23Z"
        fill="#F6CA66"
        stroke="#B4821D"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Headphones band */}
      <path d="M16 33C16 22 48 22 48 33" stroke="#303841" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="12" y="29" width="6" height="12" rx="3" fill="#A56AEF" />
      <rect x="46" y="29" width="6" height="12" rx="3" fill="#A56AEF" />
      {/* OG Hoodie */}
      <path d="M20 46C20 42 44 42 44 46V56H20V46Z" fill="#231D2D" stroke="#A56AEF" strokeWidth="1.5" />
      <text x="32" y="53" textAnchor="middle" fill="#F6CA66" fontSize="8" fontWeight="800" fontFamily="Inter, sans-serif">
        OG
      </text>
      {/* Head + purple hair */}
      <rect x="20" y="21" width="24" height="22" rx="7" fill="#2B213B" stroke="#7E57C2" strokeWidth="1.5" />
      <path d="M19 27C20 18 44 18 45 27C41 24 36 25 32 23C28 25 23 24 19 27Z" fill="#A56AEF" />
      {/* Golden eyes */}
      {mood === 'happy' ? (
        <>
          <path d="M25 33C26.5 31 28.5 31 30 33" stroke="#F6CA66" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M34 33C35.5 31 37.5 31 39 33" stroke="#F6CA66" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : mood === 'warning' ? (
        <>
          <circle cx="27.5" cy="33" r="2.2" fill="#F6CA66" />
          <circle cx="36.5" cy="33" r="2.2" fill="#F6CA66" />
          <path d="M27 39C29 37 35 37 37 39" stroke="#F59E0B" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <rect x="25.5" y="30.5" width="4" height="5" rx="1.5" fill="#F6CA66" />
          <rect x="34.5" y="30.5" width="4" height="5" rx="1.5" fill="#F6CA66" />
        </>
      )}
    </svg>
  );
};
