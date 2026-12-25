import React, { useEffect, useId, useRef, useState } from 'react';
import { type OgExpression } from '../data/creator.ts';
export type { OgExpression };
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { playSound } from '../lib/sound.ts';

export type OgAnimation = 'idle' | 'wave' | 'jump' | 'sleep' | 'bonk' | 'tumble' | 'adjust' | 'catch-crown' | 'drop-in' | 'none';
export type OgVariant = 'full' | 'bust';

interface OgMascotProps {
  expression?: OgExpression;
  animation?: OgAnimation;
  variant?: OgVariant;
  size?: number;
  interactive?: boolean;
  followCursor?: boolean;
  showSparkles?: boolean;
  showRing?: boolean;
  forceShow?: boolean;
  className?: string;
  label?: string;
  onClick?: () => void;
  onCrownClick?: () => void;
}

/**
 * Official scalable SVG rig for OG (Developer Edition).
 * Colors strictly match the authoritative reference sheets:
 * Primary #A56AEF, Highlight #C69AF9, Deep #7944BC, Face #30213E,
 * Hoodie #27232F, Crown Gold #F6CA66, Eye Glow #FFE2A0, Lavender #E8D5FF.
 */
export const OgMascot: React.FC<OgMascotProps> = ({
  expression = 'default',
  animation = 'idle',
  variant = 'full',
  size = 140,
  interactive = false,
  followCursor = false,
  showSparkles,
  showRing = false,
  forceShow = false,
  className = '',
  label = 'OG Developer Edition mascot',
  onClick,
  onCrownClick,
}) => {
  const { preferences } = useWorkspace();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const clipId = useId();
  const [inView, setInView] = useState(true);
  const [blink, setBlink] = useState(false);
  const [crownMode, setCrownMode] = useState<'float' | 'wobble' | 'catch'>('float');
  const [tempAction, setTempAction] = useState<'none' | 'wave' | 'bonk' | 'tumble' | 'adjust'>('none');
  const [clickCount, setClickCount] = useState(0);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

  const reduced =
    preferences.reducedMotion ||
    preferences.mascotReduced ||
    preferences.performanceMode === 'performance';

  const shouldShowSparkles =
    showSparkles ?? (expression === 'celebrating' || expression === 'excited' || expression === 'proud');

  // Pause animations offscreen to keep frame rate light
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Occasional natural blinking for open-eye expressions
  useEffect(() => {
    if (reduced || !inView || animation === 'none') return;
    const canBlink = ['default', 'thinking', 'confused', 'curious', 'sad', 'shocked'].includes(expression);
    if (!canBlink) return;
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      if (Math.random() < 0.45) {
        setBlink(true);
        blinkTimeout = window.setTimeout(() => setBlink(false), 140);
      }
    }, 3400);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, [expression, reduced, inView, animation]);

  // Optional gentle cursor eye-tracking
  useEffect(() => {
    if (!followCursor || reduced || !inView) {
      setEyeOffset({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: PointerEvent) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.4;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 260));
      setEyeOffset({ x: dx * 2.8, y: dy * 2.0 });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [followCursor, reduced, inView]);

  if (!forceShow && !preferences.mascotEnabled) return null;

  const isWaving =
    tempAction === 'wave' || expression === 'waving' || expression === 'celebrating' || animation === 'wave';

  const triggerCrownWobble = (e: React.MouseEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    playSound('ogCrown');
    const nextMode = clickCount % 3 === 2 ? 'catch' : 'wobble';
    setClickCount((c) => c + 1);
    setCrownMode('float');
    window.requestAnimationFrame(() => setCrownMode(nextMode));
    window.setTimeout(() => setCrownMode('float'), nextMode === 'catch' ? 920 : 680);
    onCrownClick?.();
  };

  const handleRootClick = () => {
    if (interactive) {
      const next = clickCount % 4;
      setClickCount((c) => c + 1);
      if (next === 0) {
        playSound('ogBonk');
        setTempAction('bonk');
        window.setTimeout(() => setTempAction('none'), 700);
      } else if (next === 1) {
        playSound('mascot');
        setTempAction('wave');
        window.setTimeout(() => setTempAction('none'), 900);
      } else if (next === 2) {
        playSound('ogCrown');
        setTempAction('adjust');
        window.setTimeout(() => setTempAction('none'), 720);
      } else {
        playSound('ogBonk');
        setTempAction('tumble');
        window.setTimeout(() => setTempAction('none'), 880);
      }
    }
    onClick?.();
  };

  const activeAnim = tempAction !== 'none' && tempAction !== 'wave' ? tempAction : animation;

  const bodyAnimStyle: React.CSSProperties | undefined =
    reduced || activeAnim === 'none'
      ? undefined
      : activeAnim === 'drop-in'
      ? { animation: 'og-drop-bounce 680ms cubic-bezier(0.22, 1, 0.36, 1) both' }
      : activeAnim === 'tumble'
      ? { animation: 'og-tumble 860ms cubic-bezier(0.3, 0.7, 0.4, 1)' }
      : activeAnim === 'adjust'
      ? { animation: 'og-adjust-phones 680ms ease-in-out' }
      : activeAnim === 'jump' || expression === 'celebrating'
      ? { animation: 'og-jump 950ms cubic-bezier(0.25, 0.9, 0.35, 1) infinite' }
      : activeAnim === 'bonk'
      ? { animation: 'og-bonk 680ms ease-in-out' }
      : { animation: 'og-breathe 3.2s ease-in-out infinite' };

  const crownAnimStyle: React.CSSProperties | undefined =
    reduced || animation === 'none'
      ? { transform: 'rotate(12deg)' }
      : crownMode === 'catch' || animation === 'catch-crown'
      ? { animation: 'og-crown-catch 900ms cubic-bezier(0.22, 1, 0.36, 1)' }
      : crownMode === 'wobble'
      ? { animation: 'og-crown-wobble 650ms cubic-bezier(0.2, 0.9, 0.3, 1.2)' }
      : { animation: 'og-crown-float 3.4s ease-in-out infinite' };

  const viewBox = variant === 'bust' ? '14 6 172 172' : '0 0 200 226';
  const height = variant === 'bust' ? size : Math.round(size * 1.13);

  const renderEyes = () => {
    const ox = eyeOffset.x;
    const oy = eyeOffset.y;

    if (blink) {
      return (
        <g stroke="#FFE2A0" strokeWidth="4.2" strokeLinecap="round" transform={`translate(${ox}, ${oy})`}>
          <line x1="76" y1="100" x2="88" y2="100" />
          <line x1="112" y1="100" x2="124" y2="100" />
        </g>
      );
    }

    switch (expression) {
      case 'happy':
      case 'celebrating':
      case 'waving':
      case 'proud':
        return (
          <g fill="none" stroke="#FFE2A0" strokeWidth="4.6" strokeLinecap="round" transform={`translate(${ox * 0.5}, ${oy * 0.5})`}>
            <path d="M74 103 Q82 91 90 103" />
            <path d="M110 103 Q118 91 126 103" />
          </g>
        );
      case 'excited':
        return (
          <g fill="#FFE2A0" transform={`translate(${ox}, ${oy})`}>
            <rect x="76" y="88" width="10" height="22" rx="5" />
            <rect x="114" y="88" width="10" height="22" rx="5" />
          </g>
        );
      case 'shocked':
        return (
          <g fill="#FFE2A0" transform={`translate(${ox * 0.4}, ${oy * 0.4})`}>
            <ellipse cx="82" cy="98" rx="6.5" ry="10.5" />
            <ellipse cx="118" cy="98" rx="6.5" ry="10.5" />
          </g>
        );
      case 'sleepy':
        return (
          <g fill="none" stroke="#FFE2A0" strokeWidth="4.2" strokeLinecap="round">
            <path d="M74 99 Q82 106 90 99" />
            <path d="M110 99 Q118 106 126 99" />
          </g>
        );
      case 'confused':
        return (
          <g fill="#FFE2A0" transform={`translate(${ox}, ${oy})`}>
            <rect x="77" y="90" width="9" height="17" rx="4.5" />
            <ellipse cx="118" cy="100" rx="4.5" ry="5.5" />
          </g>
        );
      case 'annoyed':
        return (
          <g stroke="#FFE2A0" strokeWidth="4.2" strokeLinecap="round" transform={`translate(${ox * 0.5}, ${oy * 0.5})`}>
            <line x1="74" y1="92" x2="90" y2="99" />
            <line x1="126" y1="92" x2="110" y2="99" />
            <line x1="82" y1="96" x2="82" y2="105" />
            <line x1="118" y1="96" x2="118" y2="105" />
          </g>
        );
      case 'cool':
        return (
          <g transform={`translate(${ox * 0.35}, ${oy * 0.35})`}>
            <rect x="68" y="90" width="29" height="16" rx="4" fill="#14101C" stroke="#E8D5FF" strokeWidth="2.2" />
            <rect x="103" y="90" width="29" height="16" rx="4" fill="#14101C" stroke="#E8D5FF" strokeWidth="2.2" />
            <line x1="97" y1="96" x2="103" y2="96" stroke="#E8D5FF" strokeWidth="2.2" />
            <line x1="73" y1="94" x2="79" y2="101" stroke="#E8D5FF" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
            <line x1="108" y1="94" x2="114" y2="101" stroke="#E8D5FF" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
          </g>
        );
      case 'curious':
        return (
          <g fill="#FFE2A0" transform={`translate(${ox + 1.5}, ${oy - 1})`}>
            <rect x="76" y="90" width="10" height="17" rx="5" />
            <rect x="114" y="89" width="10" height="19" rx="5" />
          </g>
        );
      case 'thinking':
      case 'sad':
      case 'default':
      default:
        return (
          <g fill="#FFE2A0" transform={`translate(${ox}, ${oy})`}>
            <rect x="76" y="89" width="10" height="18" rx="5" />
            <rect x="114" y="89" width="10" height="18" rx="5" />
          </g>
        );
    }
  };

  const renderMouth = () => {
    switch (expression) {
      case 'excited':
      case 'celebrating':
        return <ellipse cx="100" cy="119" rx="10" ry="6.5" fill="#1B1228" stroke="#A56AEF" strokeWidth="2" />;
      case 'shocked':
        return <ellipse cx="100" cy="120" rx="6.5" ry="7.5" fill="#1B1228" stroke="#A56AEF" strokeWidth="2" />;
      case 'sleepy':
        return <ellipse cx="100" cy="118" rx="5" ry="3.8" fill="#A56AEF" opacity="0.85" />;
      case 'thinking':
        return <line x1="92" y1="118" x2="108" y2="118" stroke="#C69AF9" strokeWidth="3.2" strokeLinecap="round" />;
      case 'confused':
      case 'annoyed':
      case 'sad':
        return <path d="M90 122 Q100 113 110 122" fill="none" stroke="#C69AF9" strokeWidth="3.2" strokeLinecap="round" />;
      case 'curious':
        return <path d="M93 118 Q101 122 108 116" fill="none" stroke="#C69AF9" strokeWidth="3.2" strokeLinecap="round" />;
      case 'happy':
      case 'cool':
      case 'waving':
      case 'proud':
      case 'default':
      default:
        return <path d="M88 115 Q100 126 112 115" fill="none" stroke="#A56AEF" strokeWidth="3.4" strokeLinecap="round" />;
    }
  };

  return (
    <svg
      ref={svgRef}
      width={size}
      height={height}
      viewBox={viewBox}
      role="img"
      aria-label={label}
      onClick={interactive ? handleRootClick : undefined}
      className={`select-none ${interactive ? 'cursor-pointer' : ''} ${!inView || reduced ? 'og-paused' : ''} ${className}`}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="46" y="64" width="108" height="66" rx="14" />
        </clipPath>
      </defs>

      {/* Optional subtle background halo ring */}
      {showRing && (
        <circle
          cx="100"
          cy="112"
          r="88"
          fill="none"
          stroke="#A56AEF"
          strokeOpacity="0.18"
          strokeWidth="1.5"
        />
      )}

      {/* Optional sparkles (matching purple & gold + motif) */}
      {shouldShowSparkles && (
        <g aria-hidden="true">
          <g transform="translate(26, 78)" style={reduced ? undefined : { animation: 'og-sparkle 2.4s ease-in-out infinite' }}>
            <path d="M0 -7 V7 M-7 0 H7" stroke="#A56AEF" strokeWidth="2.8" strokeLinecap="round" />
          </g>
          <g transform="translate(174, 58)" style={reduced ? undefined : { animation: 'og-sparkle 2.1s 0.4s ease-in-out infinite' }}>
            <path d="M0 -6.5 V6.5 M-6.5 0 H6.5" stroke="#F6CA66" strokeWidth="2.8" strokeLinecap="round" />
          </g>
          <g transform="translate(182, 134)" style={reduced ? undefined : { animation: 'og-sparkle 2.6s 0.8s ease-in-out infinite' }}>
            <path d="M0 -6 V6 M-6 0 H6" stroke="#A56AEF" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <g transform="translate(30, 156)" style={reduced ? undefined : { animation: 'og-sparkle 2.2s 0.2s ease-in-out infinite' }}>
            <path d="M0 -6 V6 M-6 0 H6" stroke="#F6CA66" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        </g>
      )}

      {/* Ground shadow */}
      <ellipse
        cx="100"
        cy={variant === 'bust' ? 173 : 216}
        rx={variant === 'bust' ? 42 : 52}
        ry="6.5"
        fill="#000000"
        fillOpacity="0.28"
      />

      <g style={{ ...bodyAnimStyle, transformOrigin: '100px 180px' }}>
        {/* Full-body Legs & Shoes */}
        {variant === 'full' && (
          <g>
            {/* Pants */}
            <rect x="70" y="182" width="26" height="24" rx="4" fill="#27232F" stroke="#5D3D88" strokeWidth="2" />
            <rect x="104" y="182" width="26" height="24" rx="4" fill="#27232F" stroke="#5D3D88" strokeWidth="2" />
            <line x1="72" y1="191" x2="94" y2="195" stroke="#6E4E9C" strokeWidth="1.6" strokeOpacity="0.7" />
            <line x1="128" y1="191" x2="106" y2="195" stroke="#6E4E9C" strokeWidth="1.6" strokeOpacity="0.7" />
            {/* Chunky purple shoes */}
            <rect x="64" y="202" width="34" height="14" rx="6" fill="#A56AEF" stroke="#C69AF9" strokeWidth="2" />
            <rect x="102" y="202" width="34" height="14" rx="6" fill="#A56AEF" stroke="#C69AF9" strokeWidth="2" />
          </g>
        )}

        {/* Arms */}
        <g>
          {/* Left arm (viewer left) */}
          <g transform="rotate(14 58 140)">
            <rect x="44" y="132" width="22" height="44" rx="9" fill="#27232F" stroke="#5D3D88" strokeWidth="2.2" />
            <rect x="45" y="166" width="20" height="15" rx="7" fill="#A56AEF" stroke="#C69AF9" strokeWidth="1.6" />
          </g>

          {/* Right arm (viewer right — raises to wave/celebrate!) */}
          <g
            style={
              isWaving
                ? {
                    transformOrigin: '142px 142px',
                    transform: 'rotate(-118deg)',
                    ...(reduced ? {} : { animation: 'og-wave 680ms ease-in-out infinite' }),
                  }
                : { transform: 'rotate(-14deg)', transformOrigin: '142px 140px' }
            }
          >
            <rect x="134" y="132" width="22" height="44" rx="9" fill="#27232F" stroke="#5D3D88" strokeWidth="2.2" />
            <rect x="135" y="166" width="20" height="15" rx="7" fill="#A56AEF" stroke="#C69AF9" strokeWidth="1.6" />
          </g>
          {isWaving && (
            <g stroke="#E8D5FF" strokeWidth="2" strokeLinecap="round" opacity="0.75">
              <line x1="168" y1="98" x2="175" y2="92" />
              <line x1="173" y1="108" x2="181" y2="106" />
            </g>
          )}
        </g>

        {/* Hoodie Torso */}
        <g>
          <rect
            x="64"
            y="128"
            width="72"
            height={variant === 'bust' ? 44 : 58}
            rx="12"
            fill="#27232F"
            stroke="#5D3D88"
            strokeWidth="2.5"
          />
          {/* Collar V + Drawstrings */}
          <path d="M90 129 L100 139 L110 129" fill="none" stroke="#9A72D2" strokeWidth="2" strokeLinejoin="round" />
          <line x1="87" y1="133" x2="84" y2="152" stroke="#C69AF9" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
          <line x1="113" y1="133" x2="116" y2="152" stroke="#C69AF9" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
          {/* OG Lettering */}
          <text
            x="100"
            y="162"
            textAnchor="middle"
            fill="#E8D5FF"
            fontSize="24"
            fontWeight="900"
            letterSpacing="0.5"
            style={{ fontFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' }}
          >
            OG
          </text>
          {/* Kangaroo pocket (full body) */}
          {variant === 'full' && (
            <path
              d="M81 178 L86 168 H114 L119 178 Z"
              fill="#221D2B"
              stroke="#6E4E9C"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          )}
        </g>

        {/* Spiky Messy Hair (back tufts peeking out) */}
        <g fill="#A56AEF" stroke="#E8D5FF" strokeWidth="1.4" strokeLinejoin="round">
          <polygon points="52,66 42,50 62,56" />
          <polygon points="62,56 58,36 78,48" />
          <polygon points="84,48 98,32 112,48" />
          <polygon points="118,50 132,38 134,56" />
          <polygon points="140,62 156,54 146,72" />
          <polygon points="48,74 36,70 46,84" />
        </g>

        {/* Headphone Headband Arch */}
        <path
          d="M42 84 C42 36, 158 36, 158 84"
          fill="none"
          stroke="#26222E"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M44 82 C44 39, 156 39, 156 82"
          fill="none"
          stroke="#A56AEF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />

        {/* Purple Rounded-Square Head Frame */}
        <rect
          x="46"
          y="54"
          width="108"
          height="78"
          rx="18"
          fill="#A56AEF"
          stroke="#7944BC"
          strokeWidth="2.4"
        />
        {/* Top hair highlight plate */}
        <path
          d="M52 72 Q52 56 68 56 H132 Q148 56 148 72 V78 L130 68 L116 80 L98 67 L80 80 L66 68 Z"
          fill="#B680F5"
        />
        {/* Dark Shadowed Face Interior */}
        <rect x="56" y="72" width="88" height="53" rx="12" fill="#30213E" />

        {/* Hair bangs overlapping face top */}
        <path
          d="M56 79 L68 68 L82 82 L98 68 L114 82 L130 69 L144 79 V66 H56 Z"
          fill="#A56AEF"
        />
        <path
          d="M58 78 L69 68 L82 80 L98 67 L114 80 L130 68 L142 78"
          fill="none"
          stroke="#E8D5FF"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />

        {/* Eyes & Mouth */}
        {renderEyes()}
        {renderMouth()}

        {/* Tear drop for Sad expression */}
        {expression === 'sad' && (
          <path
            d="M126 105 C126 105 121 114 121 117 C121 120 123.3 122 126 122 C128.7 122 131 120 131 117 C131 114 126 105 126 105 Z"
            fill="#67D4F5"
          />
        )}

        {/* Thinking dots */}
        {expression === 'thinking' && (
          <g fill="#C69AF9">
            <circle cx="152" cy="70" r="3" />
            <circle cx="162" cy="60" r="4.5" />
          </g>
        )}

        {/* Sleepy Zzz */}
        {expression === 'sleepy' && (
          <g fill="#C69AF9" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            <text
              x="156"
              y="62"
              fontSize="13"
              style={reduced ? undefined : { animation: 'og-sleep-z 2.6s ease-out infinite' }}
            >
              z
            </text>
            <text
              x="166"
              y="48"
              fontSize="17"
              style={reduced ? undefined : { animation: 'og-sleep-z 2.6s 0.9s ease-out infinite' }}
            >
              Z
            </text>
          </g>
        )}

        {/* Oversized Gaming Headphones Earcups */}
        <g>
          {/* Left Earcup */}
          <rect x="34" y="76" width="20" height="40" rx="8" fill="#7944BC" stroke="#E8D5FF" strokeWidth="2.2" />
          <rect x="38" y="82" width="12" height="28" rx="4" fill="#A56AEF" />
          <line x1="42" y1="88" x2="42" y2="104" stroke="#E8D5FF" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          {/* Right Earcup */}
          <rect x="146" y="76" width="20" height="40" rx="8" fill="#7944BC" stroke="#E8D5FF" strokeWidth="2.2" />
          <rect x="150" y="82" width="12" height="28" rx="4" fill="#A56AEF" />
          <line x1="158" y1="88" x2="158" y2="104" stroke="#E8D5FF" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          {/* Headset Mic Boom */}
          <path d="M150 112 Q144 127 124 124" fill="none" stroke="#9B82C4" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="115" y="120" width="12" height="7" rx="3.5" fill="#C69AF9" stroke="#7944BC" strokeWidth="1.4" />
        </g>

        {/* Floating Tilted Royal Gold Crown with Purple Diamond Gem */}
        <g
          onClick={triggerCrownWobble}
          className={interactive ? 'cursor-pointer' : undefined}
          style={{
            transformOrigin: '118px 26px',
            ...crownAnimStyle,
          }}
        >
          <path
            d="M90 36 L86 14 L106 24 L118 6 L130 24 L150 14 L146 36 Z"
            fill="#F6CA66"
            stroke="#D9A63B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="90" y="34" width="56" height="8" rx="3" fill="#EBB84D" stroke="#D9A63B" strokeWidth="1.8" />
          <polygon points="118,19 124,26 118,33 112,26" fill="#A56AEF" stroke="#E8D5FF" strokeWidth="1.2" />
        </g>
      </g>
    </svg>
  );
};
