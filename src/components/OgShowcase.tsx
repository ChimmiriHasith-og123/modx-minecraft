import React, { useEffect, useRef, useState } from 'react';
import { Download, FileCode2, Info, Sparkles } from 'lucide-react';
import { OG_EXPRESSIONS, type OgExpression } from '../data/creator.ts';
import { OgMascot, type OgAnimation } from './OgMascot.tsx';
import { downloadOgSkinPng, downloadSvgElement, renderOgSkinToCanvas } from '../lib/ogSkin.ts';
import { Button } from './UI.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';

const BACKGROUNDS = [
  { id: 'dark', label: 'Obsidian', className: 'bg-[#14101C]' },
  { id: 'gradient', label: 'Twilight', className: 'bg-gradient-to-br from-[#1C142B] via-[#13101B] to-[#0D1A18]' },
  { id: 'grid', label: 'Studio grid', className: 'bg-[#14101C] bg-[radial-gradient(#A56AEF22_1px,transparent_1px)] [background-size:16px_16px]' },
  { id: 'light', label: 'Light', className: 'bg-[#F1EEF7]' },
] as const;

export const OgShowcase: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { pushToast } = useWorkspace();
  const [expression, setExpression] = useState<OgExpression>('default');
  const [animation, setAnimation] = useState<OgAnimation>('idle');
  const [bg, setBg] = useState<(typeof BACKGROUNDS)[number]['id']>('gradient');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const skinCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (skinCanvasRef.current) {
      renderOgSkinToCanvas(skinCanvasRef.current, 3);
    }
  }, []);

  const currentBg = BACKGROUNDS.find((b) => b.id === bg) ?? BACKGROUNDS[0];
  const currentMeta = OG_EXPRESSIONS.find((e) => e.id === expression) ?? OG_EXPRESSIONS[0];

  const handleSvgExport = () => {
    const svg = stageRef.current?.querySelector('svg') ?? null;
    if (downloadSvgElement(svg, `og-mascot-${expression}.svg`)) {
      pushToast('Mascot SVG downloaded', 'success', `og-mascot-${expression}.svg`);
    }
  };

  const handleSkinExport = () => {
    downloadOgSkinPng('og-developer-edition-skin-64x64.png');
    pushToast('64×64 Minecraft skin exported', 'success', 'Ready to upload to your Minecraft launcher profile.');
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Preview Stage */}
        <div
          ref={stageRef}
          className={`lg:col-span-5 relative flex flex-col items-center justify-center p-6 sm:p-8 min-h-[290px] transition-colors ${currentBg.className}`}
        >
          <OgMascot
            expression={expression}
            animation={animation}
            variant="full"
            size={compact ? 148 : 172}
            interactive
            followCursor
            showRing
            forceShow
          />
          <div className={`mt-4 text-center text-xs ${bg === 'light' ? 'text-[#30213E]' : 'text-[#E8D5FF]'}`}>
            <span className="font-semibold">{currentMeta.label}</span>
            <span className="opacity-70"> · {currentMeta.usage}</span>
            <div className="opacity-60 text-[11px] mt-0.5">Click OG to wave or tap the crown to wobble</div>
          </div>
        </div>

        {/* Controls & 64x64 Skin */}
        <div className="lg:col-span-7 p-5 sm:p-6 space-y-5 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)]">
          <div>
            <div className="text-xs font-semibold text-[var(--text)] mb-2">Expression</div>
            <div className="flex flex-wrap gap-1.5">
              {OG_EXPRESSIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setExpression(item.id)}
                  className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors cursor-pointer ${
                    expression === item.id
                      ? 'border-[#A56AEF] bg-[#A56AEF]/15 text-[var(--text)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--border)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-[var(--text)] mb-2">Animation</div>
              <div className="flex flex-wrap gap-1.5">
                {(['idle', 'wave', 'jump', 'bonk', 'none'] as OgAnimation[]).map((anim) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => setAnimation(anim)}
                    className={`px-2.5 py-1 text-xs rounded-md border capitalize transition-colors cursor-pointer ${
                      animation === anim
                        ? 'border-[#F6CA66] bg-[#F6CA66]/15 text-[var(--text)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    {anim}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-[var(--text)] mb-2">Stage background</div>
              <div className="flex flex-wrap gap-1.5">
                {BACKGROUNDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setBg(item.id)}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      bg === item.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Asset & 64x64 Skin Export */}
          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <canvas
                ref={skinCanvasRef}
                width={192}
                height={192}
                aria-label="64 by 64 Minecraft OG skin texture preview"
                className="w-16 h-16 rounded-md border border-[var(--border)] bg-[#14101C] shrink-0"
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="min-w-0 text-xs">
                <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#F6CA66] shrink-0" />
                  OG 64×64 Minecraft Skin
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                  Standard vanilla UV layout. Floating detached crown geometry requires a mod-dependent player model.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button size="sm" variant="secondary" onClick={handleSvgExport}>
                <FileCode2 className="w-3.5 h-3.5" />
                SVG
              </Button>
              <Button size="sm" variant="primary" onClick={handleSkinExport}>
                <Download className="w-3.5 h-3.5" />
                Skin PNG
              </Button>
            </div>
          </div>

          <div className="text-[11px] text-[var(--text-muted)] flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Official OG palette: purple <span className="font-mono">#A56AEF</span>, highlight{' '}
              <span className="font-mono">#C69AF9</span>, charcoal <span className="font-mono">#27232F</span>, and royal gold{' '}
              <span className="font-mono">#F6CA66</span>.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
