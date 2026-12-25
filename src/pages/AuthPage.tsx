import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Github,
  Info,
  Lock,
  LogIn,
  Mail,
  ShieldAlert,
  Trash2,
  UserPlus,
  KeyRound,
  CloudOff,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { OgMascot, type OgAnimation, type OgExpression } from '../components/OgMascot.tsx';
import { BrandMark } from '../components/BrandMark.tsx';
import { Button } from '../components/UI.tsx';
import { playSound } from '../lib/sound.ts';

type AuthTab = 'signin' | 'signup' | 'reset' | 'verify';

interface AuthStatusResponse {
  configured: boolean;
  mode: 'firebase' | 'guest-only';
  providers: {
    email: boolean;
    google: boolean;
    github: boolean;
  };
  cloudSyncConfigured: boolean;
  passwordResetConfigured: boolean;
  emailVerificationConfigured: boolean;
  setupHint?: string;
}

export const AuthPage: React.FC = () => {
  const { setRoute, preferences, modpacks, favorites, pushToast } = useWorkspace();
  const [tab, setTab] = useState<AuthTab>('signin');
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState(preferences.displayName || '');
  const [showPassword, setShowPassword] = useState(false);
  const [formNotice, setFormNotice] = useState<{ tone: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [ogMood, setOgMood] = useState<{ expr: OgExpression; anim: OgAnimation }>({
    expr: 'waving',
    anim: 'idle',
  });
  const [showDeleteInfo, setShowDeleteInfo] = useState(false);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: AuthStatusResponse) => setStatus(data))
      .catch(() => {
        setStatusError('Unable to check authentication configuration right now. Continuing in local guest mode.');
        setStatus({
          configured: false,
          mode: 'guest-only',
          providers: { email: false, google: false, github: false },
          cloudSyncConfigured: false,
          passwordResetConfigured: false,
          emailVerificationConfigured: false,
        });
      });
  }, []);

  const isConfigured = Boolean(status?.configured);

  const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotice(null);

    if (tab !== 'verify' && !validateEmail(email)) {
      playSound('error');
      setOgMood({ expr: 'confused', anim: 'bonk' });
      setFormNotice({ tone: 'error', text: 'Enter a valid email address.' });
      return;
    }

    if ((tab === 'signin' || tab === 'signup') && password.length < 8) {
      playSound('error');
      setOgMood({ expr: 'confused', anim: 'bonk' });
      setFormNotice({ tone: 'error', text: 'Password must be at least 8 characters.' });
      return;
    }

    if (tab === 'signup' && password !== confirmPassword) {
      playSound('error');
      setOgMood({ expr: 'annoyed', anim: 'tumble' });
      setFormNotice({ tone: 'error', text: 'Passwords do not match.' });
      return;
    }

    if (!isConfigured) {
      playSound('toggle');
      setOgMood({ expr: 'thinking', anim: 'idle' });
      setFormNotice({
        tone: 'warning',
        text: 'Authentication is not configured on this MODX server. No account or session was created. Continue as a guest to keep using all local features safely.',
      });
      return;
    }

    // If a future Firebase config is added without wiring client SDK yet, remain honest.
    setOgMood({ expr: 'thinking', anim: 'idle' });
    setFormNotice({
      tone: 'info',
      text: 'Server authentication environment variables detected, but the client Firebase SDK is not yet initialized in this build.',
    });
  };

  const handleProviderClick = (provider: 'Google' | 'GitHub') => {
    playSound('tap');
    setOgMood({ expr: 'thinking', anim: 'idle' });
    setFormNotice({
      tone: 'warning',
      text: `${provider} sign-in is not configured on this server yet. No external OAuth request was sent.`,
    });
  };

  const handleGuestContinue = () => {
    playSound('ogCelebrate');
    setOgMood({ expr: 'celebrating', anim: 'jump' });
    pushToast('Continuing as guest', 'info', 'All modpacks and settings stay stored locally in this browser.');
    window.setTimeout(() => setRoute('overview'), 180);
  };

  return (
    <div className="max-w-4xl mx-auto py-2 sm:py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button size="sm" variant="secondary" onClick={() => setRoute('overview')}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to MODX
        </Button>
        <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <CloudOff className="w-3.5 h-3.5" />
          <span>{isConfigured ? 'Auth configured' : 'Local-only guest mode'}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xl">
        {/* Left Minecraft-inspired emerald voxel atmosphere column */}
        <div className="lg:col-span-5 relative p-6 sm:p-8 bg-gradient-to-br from-[#0F231C] via-[#101A17] to-[#111518] border-b lg:border-b-0 lg:border-r border-[var(--border)] flex flex-col justify-between gap-6 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-[#38D996]/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 right-0 h-20 opacity-15"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(56,217,150,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,217,150,0.4) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />

          <div className="relative z-10 space-y-3">
            <BrandMark />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white text-balance">
              Optional accounts. Never forced.
            </h1>
            <p className="text-xs text-[#B6CFC4] leading-relaxed">
              MODX works fully as a local-first guest workspace. Sign in is only needed when cloud sync is configured by your server administrator.
            </p>
          </div>

          <div className="relative z-10 flex flex-col items-center py-2">
            <OgMascot
              expression={ogMood.expr}
              animation={ogMood.anim}
              variant="full"
              size={140}
              interactive
              followCursor
              showRing
              forceShow
            />
            <p className="mt-2 text-[11px] text-[#CBE6DA] text-center max-w-[230px]">
              {isConfigured
                ? 'Ready when you are.'
                : 'Guest mode keeps all your packs right here on this device.'}
            </p>
          </div>

          <div className="relative z-10 rounded-lg border border-white/10 bg-black/25 p-3 text-[11px] text-[#B6CFC4] space-y-1">
            <div className="font-medium text-white">Your current local workspace</div>
            <div className="tabular-nums">
              {modpacks.length} modpack{modpacks.length === 1 ? '' : 's'} · {favorites.length} favorite{favorites.length === 1 ? '' : 's'}
            </div>
            <div className="text-[#8EB0A2]">Stored privately in browser IndexedDB</div>
          </div>
        </div>

        {/* Right Forms column */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          {/* Honest configuration notice */}
          {!isConfigured && (
            <div
              role="status"
              className="rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 p-3.5 text-xs text-[var(--text)] space-y-1.5"
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--warning)]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Accounts &amp; cloud sync are not configured on this server
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                {statusError ??
                  status?.setupHint ??
                  'No authentication provider is currently connected. MODX will never fake a login or simulate cloud sync.'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono break-words">
                Admin setup: configure VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and Firestore rules.
              </p>
            </div>
          )}

          {/* Mode tabs */}
          <div className="flex flex-wrap gap-1 border-b border-[var(--border)] pb-2" role="tablist" aria-label="Authentication options">
            {(
              [
                { id: 'signin', label: 'Sign in', icon: LogIn },
                { id: 'signup', label: 'Sign up', icon: UserPlus },
                { id: 'reset', label: 'Reset password', icon: KeyRound },
                { id: 'verify', label: 'Verify email', icon: CheckCircle2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    playSound('tap');
                    setTab(item.id);
                    setFormNotice(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {tab === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--text)]">
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Builder name"
                  className="w-full h-10 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            {tab !== 'verify' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--text)]">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 pl-9 pr-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
            )}

            {(tab === 'signin' || tab === 'signup') && (
              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--text)]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full h-10 pl-9 pr-10 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {tab === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-confirm" className="block text-xs font-medium text-[var(--text)]">
                  Confirm password
                </label>
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-10 px-3 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            {tab === 'verify' && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] p-4 text-xs text-[var(--text-secondary)] space-y-2">
                <div className="font-medium text-[var(--text)]">Email verification status</div>
                <p>
                  {isConfigured
                    ? 'Once signed in, you can request a verification email to confirm ownership of your account.'
                    : 'No account is currently signed in and no email verification service is configured on this server.'}
                </p>
              </div>
            )}

            {formNotice && (
              <div
                role="alert"
                className={`rounded-md border px-3 py-2.5 text-xs flex items-start gap-2 ${
                  formNotice.tone === 'error'
                    ? 'border-[var(--error)]/40 bg-[var(--error)]/10 text-[var(--error)]'
                    : formNotice.tone === 'warning'
                    ? 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning)]'
                    : 'border-[var(--info)]/40 bg-[var(--info)]/10 text-[var(--info)]'
                }`}
              >
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formNotice.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button type="submit" variant="primary" size="md">
                {tab === 'signin'
                  ? 'Sign in'
                  : tab === 'signup'
                  ? 'Create account'
                  : tab === 'reset'
                  ? 'Send reset link'
                  : 'Resend verification'}
              </Button>
              <Button type="button" variant="secondary" size="md" onClick={handleGuestContinue}>
                Continue as guest
              </Button>
            </div>
          </form>

          {/* OAuth Provider Buttons */}
          <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              External providers
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="justify-center"
                onClick={() => handleProviderClick('Google')}
              >
                <span className="font-bold text-[13px] leading-none">G</span>
                <span>Google {status?.providers.google ? '' : '(Not configured)'}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="justify-center"
                onClick={() => handleProviderClick('GitHub')}
              >
                <Github className="w-4 h-4" />
                <span>GitHub {status?.providers.github ? '' : '(Not configured)'}</span>
              </Button>
            </div>
          </div>

          {/* Session restoration & Account deletion honesty */}
          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <span>Session restore: Local guest workspace active</span>
            <button
              type="button"
              onClick={() => setShowDeleteInfo((v) => !v)}
              className="inline-flex items-center gap-1 hover:text-[var(--error)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete data / account
            </button>
          </div>

          {showDeleteInfo && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg)] p-3.5 text-xs text-[var(--text-secondary)] space-y-2">
              <p>
                No remote account exists in guest mode. To wipe your local modpacks, favorites, and Recall history from this browser, open{' '}
                <button
                  type="button"
                  onClick={() => setRoute('settings')}
                  className="text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Settings → Privacy
                </button>
                .
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
