import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  Compass,
  Sparkles,
  Package,
  BookOpen,
  Library,
  Stethoscope,
  Gauge,
  Users,
  Scale,
  Download,
  Settings,
  Code2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Moon,
  Monitor,
  Menu,
  X,
  Plus,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  Bell,
  Clock,
  ArrowLeft,
  ArrowRight,
  Command,
  Crown,
  Volume2,
  VolumeX,
  User,
  LogIn,
  Heart,
  History,
  CloudOff,
} from 'lucide-react';
import { useWorkspace, type NavRoute } from '../context/WorkspaceContext.tsx';
import { playSound } from '../lib/sound.ts';
import { BrandMark } from './BrandMark.tsx';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall.ts';
import { Button, ModIcon } from './UI.tsx';
import { formatRelativeDate } from '../lib/format.ts';
import { QuickCreateMenu } from './QuickCreateMenu.tsx';

interface NavItem {
  id: NavRoute;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WORKSPACE_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'ai-builder', label: 'AI Builder', shortLabel: 'AI', icon: Sparkles },
  { id: 'modpacks', label: 'My Modpacks', shortLabel: 'Packs', icon: Package },
  { id: 'guide', label: 'Guide', icon: BookOpen },
  { id: 'my-mods', label: 'My Mods', shortLabel: 'Saved', icon: Library },
];

const MOBILE_PRIMARY_NAV: NavItem[] = [
  { id: 'overview', label: 'Home', icon: LayoutGrid },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'modpacks', label: 'Packs', icon: Package },
  { id: 'guide', label: 'Guide', icon: BookOpen },
];

const TOOLS_NAV: NavItem[] = [
  { id: 'doctor', label: 'Doctor', icon: Stethoscope },
  { id: 'boost', label: 'Boost', icon: Gauge },
  { id: 'sync', label: 'Sync', icon: Users },
  { id: 'compare', label: 'Compare', icon: Scale },
];

const SYSTEM_NAV: NavItem[] = [
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'developer', label: 'Developer Center', shortLabel: 'Docs', icon: Code2 },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    modpacks,
    selectedPack,
    selectPack,
    setCreatePackOpen,
    setFeedbackOpen,
    setCommandPaletteOpen,
    openProjectDetail,
    recentVisited,
    preferences,
    updatePreferences,
    setTheme,
    toggleMute,
    favorites,
    toasts,
    notifications,
    markAllNotificationsRead,
    clearNotifications,
    dismissToast,
    activeExportCount,
  } = useWorkspace();

  const collapsed = preferences.sidebarCollapsed;
  const setCollapsed = (next: boolean) => updatePreferences({ sidebarCollapsed: next });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIOSInstallGuide, setShowIOSInstallGuide] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const recentRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const online = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Close popovers on outside click or Escape
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (recentRef.current && !recentRef.current.contains(e.target as Node)) setRecentOpen(false);
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setRecentOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const cycleTheme = () => {
    const next =
      preferences.theme === 'dark' ? 'light' : preferences.theme === 'light' ? 'system' : 'dark';
    setTheme(next);
  };

  const ThemeIcon =
    preferences.theme === 'dark' ? Moon : preferences.theme === 'light' ? Sun : Monitor;

  const renderNavSection = (title: string, items: NavItem[]) => (
    <div className="mb-5">
      {!collapsed && (
        <div className="px-3 mb-1.5 text-[11px] font-medium tracking-wider uppercase text-[var(--text-muted)]">
          {title}
        </div>
      )}
      <nav className="space-y-0.5" aria-label={title}>
        {items.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setRoute(item.id);
                setMobileMenuOpen(false);
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-2.5 h-9 px-3 rounded-md text-sm transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)]'
              } ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );

  const mobileMoreActive =
    route === 'ai-builder' ||
    route === 'my-mods' ||
    route === 'about' ||
    route === 'creator' ||
    TOOLS_NAV.some((t) => t.id === route) ||
    SYSTEM_NAV.some((s) => s.id === route);

  return (
    <div className="min-h-dvh flex bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)] sticky top-0 h-dvh transition-[width] duration-150 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className={`h-14 flex items-center border-b border-[var(--border)] px-3 ${collapsed ? 'justify-center' : 'justify-between gap-1'}`}>
          <div className={`flex items-center min-w-0 ${collapsed ? '' : 'gap-2'}`}>
            <button
              type="button"
              onClick={() => setRoute('overview')}
              className="cursor-pointer focus-visible:outline-none shrink-0"
              aria-label="MODX Home"
            >
              <BrandMark compact={collapsed} />
            </button>
            {!collapsed && (
              <>
                <span aria-hidden="true" className="h-4 w-px bg-[var(--border)] shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    playSound('ogCrown');
                    setRoute('creator');
                  }}
                  onMouseEnter={() => playSound('hover')}
                  title="Meet the developer — CreativeOG123"
                  aria-label="Meet the developer — Hasith Chimmiri (CreativeOG123)"
                  className={`group inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium transition-all duration-150 shrink-0 cursor-pointer ${
                    route === 'creator'
                      ? 'bg-[#A56AEF]/20 text-[#D8B8FF] border border-[#A56AEF]/50 shadow-[0_0_12px_rgba(165,106,239,0.28)]'
                      : 'text-[#C69AF9] hover:text-[#F0E3FF] hover:bg-[#A56AEF]/15 hover:shadow-[0_0_12px_rgba(165,106,239,0.22)] border border-transparent'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5 text-[#F6CA66] transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" />
                  <span>Creator</span>
                </button>
              </>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-4">
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="w-full h-9 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] mb-3 cursor-pointer"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          {renderNavSection('Workspace', WORKSPACE_NAV)}
          {renderNavSection('Tools', TOOLS_NAV)}
          {renderNavSection('System', SYSTEM_NAV)}
        </div>

        {/* Active pack footer */}
        {!collapsed && (
          <div className="p-3 border-t border-[var(--border)] space-y-2">
            {selectedPack ? (
              <button
                type="button"
                onClick={() => setRoute('modpacks')}
                className="w-full text-left p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--border)] transition-colors cursor-pointer"
              >
                <div className="text-[11px] text-[var(--text-muted)]">Active pack</div>
                <div className="text-sm font-medium text-[var(--text)] truncate">{selectedPack.name}</div>
                <div className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                  {selectedPack.minecraftVersion} · {selectedPack.loader} · {selectedPack.mods.length} mods
                </div>
              </button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setCreatePackOpen(true)}
              >
                <Plus className="w-3.5 h-3.5" />
                New modpack
              </Button>
            )}
            {!isInstalled && isInstallable && (
              <Button variant="primary" size="sm" className="w-full" onClick={install}>
                <Download className="w-3.5 h-3.5" />
                Install MODX app
              </Button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <Button variant="ghost" size="sm" className="w-full" onClick={() => setShowIOSInstallGuide(true)}>
                <Download className="w-3.5 h-3.5" />
                Add to Home Screen
              </Button>
            )}
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-[var(--z-header)] h-14 flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-6 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm">
          <div className="flex items-center gap-1.5 md:hidden shrink-0">
            <button
              type="button"
              onClick={() => setRoute('overview')}
              className="shrink-0 cursor-pointer"
              aria-label="MODX Home"
            >
              <BrandMark />
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('ogCrown');
                setRoute('creator');
              }}
              title="Meet the developer — CreativeOG123"
              aria-label="About the creator"
              className={`h-9 w-9 flex items-center justify-center rounded-md border transition-colors shrink-0 cursor-pointer ${
                route === 'creator'
                  ? 'border-[#A56AEF]/60 bg-[#A56AEF]/20 text-[#F6CA66]'
                  : 'border-[#A56AEF]/30 bg-[#A56AEF]/10 text-[#F6CA66] hover:bg-[#A56AEF]/20'
              }`}
            >
              <Crown className="w-4 h-4" />
            </button>
          </div>

          {/* When desktop sidebar is collapsed, keep Creator crown reachable right at the top left */}
          {collapsed && (
            <button
              type="button"
              onClick={() => {
                playSound('ogCrown');
                setRoute('creator');
              }}
              onMouseEnter={() => playSound('hover')}
              title="Meet the developer — CreativeOG123"
              aria-label="Meet the developer — Hasith Chimmiri (CreativeOG123)"
              className={`hidden md:inline-flex group items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium shrink-0 transition-all cursor-pointer ${
                route === 'creator'
                  ? 'border-[#A56AEF]/60 bg-[#A56AEF]/20 text-[#E8D5FF]'
                  : 'border-[#A56AEF]/25 bg-[#A56AEF]/10 text-[#C69AF9] hover:border-[#A56AEF]/55 hover:shadow-[0_0_10px_rgba(165,106,239,0.22)]'
              }`}
            >
              <Crown className="w-3.5 h-3.5 text-[#F6CA66] group-hover:-rotate-12 transition-transform" />
              <span>Creator</span>
            </button>
          )}

          {/* Back / Forward browser history */}
          <div className="hidden lg:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="h-8 w-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              aria-label="Go back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => window.history.forward()}
              className="h-8 w-8 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              aria-label="Go forward"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="flex-1 max-w-md min-w-0 h-9 px-3 rounded-md border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60 flex items-center justify-between gap-2 text-sm text-[var(--text-muted)] transition-colors cursor-pointer"
            aria-label="Open command palette"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate text-xs sm:text-sm">Search mods, packs, commands…</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-mono text-[var(--text-muted)] shrink-0">
              <Command className="w-3 h-3" />K
            </span>
          </button>

          <div className="hidden xl:flex items-center gap-2 shrink-0">
            <select
              value={selectedPack?.id ?? ''}
              onChange={(e) => selectPack(e.target.value || null)}
              aria-label="Select active modpack"
              className="h-9 px-2.5 max-w-[180px] rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
            >
              {modpacks.length === 0 ? (
                <option value="">No active pack</option>
              ) : (
                modpacks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.minecraftVersion})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
            {activeExportCount > 0 && (
              <button
                type="button"
                onClick={() => setRoute('downloads')}
                className="h-9 px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 animate-bounce" />
                <span className="hidden sm:inline">Exporting</span>
              </button>
            )}

            {/* Recently Visited Popover */}
            <div className="relative hidden sm:block" ref={recentRef}>
              <button
                type="button"
                onClick={() => {
                  setRecentOpen((o) => !o);
                  setNotifOpen(false);
                }}
                title="Recently visited mods"
                aria-label="Recently visited mods"
                className="h-9 w-9 flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <Clock className="w-4 h-4" />
              </button>
              {recentOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text)]">Recently visited</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentOpen(false);
                        setRoute('my-mods');
                      }}
                      className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      My Mods
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {recentVisited.length === 0 ? (
                      <div className="p-4 text-xs text-[var(--text-muted)] text-center">
                        Projects you inspect will appear here.
                      </div>
                    ) : (
                      recentVisited.map((item) => (
                        <button
                          key={item.projectId}
                          type="button"
                          onClick={() => {
                            setRecentOpen(false);
                            openProjectDetail(item.projectId);
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[var(--elevated)]/60 text-left cursor-pointer"
                        >
                          <ModIcon src={item.iconUrl} alt={item.title} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-[var(--text)] truncate">{item.title}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {item.provider} · {formatRelativeDate(item.visitedAt)}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Notification Center Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const opening = !notifOpen;
                  setNotifOpen(opening);
                  setRecentOpen(false);
                  if (opening && unreadCount > 0) markAllNotificationsRead();
                }}
                title="Notifications"
                aria-label="Notifications"
                className="relative h-9 w-9 flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text)]">Activity</span>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={clearNotifications}
                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-[var(--text-muted)] text-center">
                        No recent notifications.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="px-3.5 py-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium text-[var(--text)]">{n.title}</span>
                            <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                              {formatRelativeDate(n.timestamp)}
                            </span>
                          </div>
                          {n.detail && <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{n.detail}</p>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Master Mute / Sound Toggle */}
            <button
              type="button"
              onClick={toggleMute}
              title={
                preferences.sound.enabled
                  ? `Mute interface sounds (${Math.round(preferences.sound.masterVolume * 100)}%)`
                  : 'Unmute interface sounds'
              }
              aria-label={preferences.sound.enabled ? 'Mute interface sounds' : 'Unmute interface sounds'}
              aria-pressed={!preferences.sound.enabled}
              className={`h-9 w-9 flex items-center justify-center rounded-md border bg-[var(--surface)] cursor-pointer transition-colors ${
                preferences.sound.enabled
                  ? 'border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--elevated)]'
              }`}
            >
              {preferences.sound.enabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              title={`Theme: ${preferences.theme} (click to switch)`}
              aria-label={`Switch theme (current: ${preferences.theme})`}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
            >
              <ThemeIcon className="w-4 h-4" />
            </button>

            {/* Account Avatar / Sign-in Dropdown */}
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => {
                  playSound('tap');
                  setAccountOpen((o) => !o);
                  setNotifOpen(false);
                  setRecentOpen(false);
                }}
                title="Account & workspace menu"
                aria-label="Open account menu"
                aria-expanded={accountOpen}
                className="h-9 px-2 sm:px-2.5 flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <span className="h-5 w-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-semibold text-[11px] shrink-0">
                  {preferences.displayName ? preferences.displayName.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
                </span>
                <span className="hidden lg:inline truncate max-w-[84px]">
                  {preferences.displayName || 'Guest'}
                </span>
              </button>
              {accountOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-2xl z-[var(--z-dropdown)] overflow-hidden">
                  <div className="px-3.5 py-3 border-b border-[var(--border-subtle)] space-y-1">
                    <div className="text-xs font-semibold text-[var(--text)] truncate">
                      {preferences.displayName || 'Guest Workspace'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <CloudOff className="w-3 h-3 shrink-0" />
                      <span>Local-only guest · Cloud sync unconfigured</span>
                    </div>
                  </div>
                  <div className="py-1.5 text-xs">
                    {[
                      { label: 'Sign in / Accounts', route: 'auth' as NavRoute, icon: LogIn },
                      { label: `My modpacks (${modpacks.length})`, route: 'modpacks' as NavRoute, icon: Package },
                      { label: `Favorites (${favorites.length})`, route: 'my-mods' as NavRoute, icon: Heart },
                      { label: 'Modding history', route: 'my-mods' as NavRoute, icon: History },
                      { label: 'Preferences', route: 'settings' as NavRoute, icon: Settings },
                      { label: 'Meet the developer', route: 'creator' as NavRoute, icon: Crown },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setAccountOpen(false);
                            setRoute(item.route);
                          }}
                          className="w-full px-3.5 py-2 flex items-center gap-2.5 text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--elevated)]/70 text-left cursor-pointer"
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <QuickCreateMenu compact />
            <QuickCreateMenu />
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 pb-8 min-w-0 animate-[modx-fade-in_160ms_ease-out]">
          {children}
        </main>

        {/* Quiet, non-intrusive platform footer */}
        <footer className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 pb-20 md:pb-8 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[11px] leading-relaxed">
            Created by{' '}
            <button
              type="button"
              onClick={() => setRoute('creator')}
              className="text-[var(--text-secondary)] hover:text-[#C69AF9] font-medium transition-colors cursor-pointer"
            >
              Hasith Chimmiri (CreativeOG123)
            </button>
            . MODX is an independent open-source tool, not affiliated with Minecraft, Mojang, Microsoft, Modrinth, or CurseForge.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 shrink-0 text-[11px]">
            <button
              type="button"
              onClick={() => setRoute('about')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              About MODX
            </button>
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Feedback
            </button>
            <button
              type="button"
              onClick={() => setRoute('developer')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => setRoute('creator')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Meet the developer
            </button>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 min-h-14 pb-safe border-t border-[var(--border)] bg-[var(--sidebar)]/95 backdrop-blur-sm flex items-center justify-around px-1"
        aria-label="Mobile navigation"
      >
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setRoute(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-medium cursor-pointer ${
                active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.shortLabel ?? item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-medium cursor-pointer ${
            mobileMoreActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Tools Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] overflow-y-auto bg-[var(--surface)] border-t border-[var(--border)] rounded-t-xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-semibold text-[var(--text)]">Tools & System</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md text-[var(--text-muted)]"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-4">
              {[
                { id: 'ai-builder' as NavRoute, label: 'AI Builder', icon: Sparkles },
                { id: 'my-mods' as NavRoute, label: 'My Mods', icon: Library },
                ...TOOLS_NAV,
                ...SYSTEM_NAV,
                { id: 'about' as NavRoute, label: 'About MODX', icon: Info },
              ].map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-md border text-sm font-medium text-left cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg)] text-[var(--text)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <Button
              variant="primary"
              className="w-full"
              onClick={() => {
                setMobileMenuOpen(false);
                setCreatePackOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Create new modpack
            </Button>
          </div>
        </div>
      )}

      {/* Offline Banner */}
      {!online && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-4 left-4 z-40 flex items-center gap-2 px-3 py-2 rounded-md border border-[var(--warning)]/50 bg-[var(--surface)] text-xs font-medium text-[var(--warning)] shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          Offline — local modpacks remain available.
        </div>
      )}

      {/* iOS PWA guide */}
      {showIOSInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSInstallGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-base font-semibold text-[var(--text)]">Install MODX on iOS</h3>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari.
              <br />
              2. Scroll down and choose <strong>Add to Home Screen</strong>.
            </p>
            <Button className="w-full mt-4" onClick={() => setShowIOSInstallGuide(false)}>
              Close
            </Button>
          </div>
        </div>
      )}

      {/* Toasts (with optional Undo action) */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-16 md:bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => {
            const Icon =
              t.tone === 'success'
                ? CheckCircle2
                : t.tone === 'error'
                ? XCircle
                : t.tone === 'warning'
                ? AlertTriangle
                : Info;
            const toneColor =
              t.tone === 'success'
                ? 'text-[var(--accent)]'
                : t.tone === 'error'
                ? 'text-[var(--error)]'
                : t.tone === 'warning'
                ? 'text-[var(--warning)]'
                : 'text-[var(--info)]';
            return (
              <div
                key={t.id}
                className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl animate-[modx-fade-in_140ms_ease-out]"
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${toneColor}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[var(--text)] leading-tight">{t.title}</p>
                  {t.detail && (
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 break-words">{t.detail}</p>
                  )}
                  {t.actionLabel && t.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        t.onAction?.();
                        dismissToast(t.id);
                      }}
                      className="mt-1.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {t.actionLabel}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="text-[var(--text-muted)] hover:text-[var(--text)] p-0.5 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
