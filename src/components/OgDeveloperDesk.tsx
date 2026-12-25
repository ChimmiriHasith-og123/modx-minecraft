import React, { useState } from 'react';
import { Monitor, Moon, Keyboard, Crown, Zap } from 'lucide-react';
import { OgMascot, type OgAnimation, type OgExpression } from './OgMascot.tsx';
import { playSound } from '../lib/sound.ts';

/**
 * Lightweight animated SVG developer desk scene for the /creator page.
 * Shows OG wearing headphones with floating crown, dual monitors, code motifs,
 * subtle purple ambient wash, tiny voxel block, and quiet MODX mark.
 */
export const OgDeveloperDesk: React.FC = () => {
  const [mood, setMood] = useState<'coding' | 'sleeping'>('coding');
  const [gag, setGag] = useState<{ expr: OgExpression; anim: OgAnimation } | null>(null);

  const runGag = (type: 'crown' | 'bonk') => {
    if (type === 'crown') {
      playSound('ogCrown');
      setGag({ expr: 'excited', anim: 'catch-crown' });
    } else {
      playSound('ogBonk');
      setGag({ expr: 'shocked', anim: 'bonk' });
    }
    window.setTimeout(() => setGag(null), 1100);
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#A56AEF]/30 bg-[#14101C] p-4 sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[420px] h-[220px] rounded-full bg-[#A56AEF]/18 blur-3xl"
      />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs text-[#E8D5FF]">
          <Monitor className="w-3.5 h-3.5 text-[#C69AF9]" />
          <span className="font-medium">Developer Desk</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1 rounded-md border border-[#A56AEF]/25 bg-[#1D1629] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => runGag('crown')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[#F6CA66] hover:bg-[#A56AEF]/20 transition-colors cursor-pointer"
              title="Make OG catch his wobbling crown"
            >
              <Crown className="w-3 h-3" />
              Crown
            </button>
            <button
              type="button"
              onClick={() => runGag('bonk')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[#E8D5FF] hover:bg-[#A56AEF]/20 transition-colors cursor-pointer"
              title="Playful cartoon bonk"
            >
              <Zap className="w-3 h-3 text-[#F6CA66]" />
              Bonk
            </button>
          </div>
          <div className="inline-flex items-center gap-1 rounded-md border border-[#A56AEF]/25 bg-[#1D1629] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMood('coding')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                mood === 'coding' ? 'bg-[#A56AEF]/25 text-[#E8D5FF]' : 'text-[#9F8FC0] hover:text-white'
              }`}
            >
              <Keyboard className="w-3 h-3" />
              Coding
            </button>
            <button
              type="button"
              onClick={() => setMood('sleeping')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer ${
                mood === 'sleeping' ? 'bg-[#A56AEF]/25 text-[#E8D5FF]' : 'text-[#9F8FC0] hover:text-white'
              }`}
            >
              <Moon className="w-3 h-3" />
              Sleep
            </button>
          </div>
        </div>
      </div>

      <div className="relative w-full aspect-[16/9] max-h-[280px] flex items-end justify-center overflow-hidden rounded-lg bg-gradient-to-b from-[#171122] to-[#0E0B14] border border-white/5">
        {/* Background Dual Monitors & Ambient Scene */}
        <svg
          viewBox="0 0 640 300"
          className="absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          {/* Wall shelf + tiny voxel block */}
          <rect x="64" y="88" width="110" height="6" rx="2" fill="#2A203A" />
          <g transform="translate(88, 60)">
            <rect x="0" y="0" width="24" height="24" rx="3" fill="#38D996" fillOpacity="0.85" />
            <rect x="0" y="0" width="24" height="8" rx="2" fill="#5EE8AE" fillOpacity="0.9" />
            <rect x="4" y="10" width="6" height="6" fill="#229968" fillOpacity="0.7" />
          </g>
          {/* Tiny purple block */}
          <rect x="128" y="68" width="18" height="18" rx="3" fill="#A56AEF" fillOpacity="0.75" />

          {/* Left monitor (code lines) */}
          <rect x="92" y="116" width="168" height="102" rx="8" fill="#1F182D" stroke="#4D3770" strokeWidth="2.5" />
          <rect x="102" y="126" width="148" height="82" rx="4" fill="#0F0B16" />
          <g opacity={mood === 'coding' ? 0.92 : 0.45}>
            <rect x="114" y="140" width="52" height="5" rx="2" fill="#A56AEF" />
            <rect x="114" y="152" width="96" height="4" rx="2" fill="#6F5B94" />
            <rect x="124" y="162" width="84" height="4" rx="2" fill="#38D996" />
            <rect x="124" y="172" width="64" height="4" rx="2" fill="#F6CA66" />
            <rect x="114" y="182" width="108" height="4" rx="2" fill="#6F5B94" />
            <rect x="114" y="192" width="44" height="4" rx="2" fill="#C69AF9" />
          </g>
          <rect x="166" y="218" width="20" height="18" fill="#2E2440" />

          {/* Right monitor (MODX emblem motif) */}
          <rect x="380" y="116" width="168" height="102" rx="8" fill="#1F182D" stroke="#4D3770" strokeWidth="2.5" />
          <rect x="390" y="126" width="148" height="82" rx="4" fill="#0F0B16" />
          <g transform="translate(442, 146)" opacity={mood === 'coding' ? 0.92 : 0.4}>
            <rect x="0" y="0" width="16" height="16" rx="3" fill="#E8D5FF" />
            <rect x="20" y="0" width="16" height="16" rx="3" fill="#38D996" />
            <rect x="0" y="20" width="16" height="16" rx="3" fill="#6F5B94" />
            <rect x="20" y="20" width="16" height="16" rx="3" fill="#A56AEF" />
          </g>
          <rect x="418" y="192" width="92" height="5" rx="2" fill="#38D996" fillOpacity="0.6" />
          <rect x="454" y="218" width="20" height="18" fill="#2E2440" />

          {/* Desk surface */}
          <rect x="24" y="232" width="592" height="16" rx="4" fill="#241B33" stroke="#5A4280" strokeWidth="1.5" />
          <rect x="24" y="248" width="592" height="52" fill="#181223" />

          {/* Mechanical keyboard */}
          <rect x="262" y="226" width="116" height="10" rx="3" fill="#34284A" stroke="#7944BC" strokeWidth="1.2" />
          {/* Coffee mug */}
          <rect x="518" y="206" width="24" height="26" rx="4" fill="#2F2640" stroke="#A56AEF" strokeWidth="1.5" />
          <path d="M542 212 Q552 216 542 225" fill="none" stroke="#A56AEF" strokeWidth="2" />
        </svg>

        {/* OG Character seated behind desk */}
        <div className="relative z-10 mb-[28px]">
          <OgMascot
            expression={gag?.expr ?? (mood === 'coding' ? 'curious' : 'sleepy')}
            animation={gag?.anim ?? (mood === 'coding' ? 'idle' : 'none')}
            variant="bust"
            size={152}
            interactive
            followCursor={mood === 'coding'}
            forceShow
            showSparkles={false}
            onCrownClick={() => runGag('crown')}
          />
        </div>
      </div>
    </div>
  );
};
