import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  HARDWARE_PRESETS,
  resolveModpack,
  exportMrpackBlob,
  type DownloadHistoryItem,
  type ModCollection,
  type ModLoader,
  type Modpack,
  type ModProjectSummary,
  type ModVersion,
  type PackModEntry,
  type ProviderId,
  type ResolutionResult,
  type SavedSearch,
} from '../../packages/core/index.ts';
import {
  clearWorkspaceState,
  DEFAULT_PREFERENCES,
  EMPTY_STATE,
  loadWorkspaceState,
  saveWorkspaceState,
  type AccentThemeId,
  type FamiliarityLevel,
  type ModxStateBlob,
  type RecallEntry,
  type RecallEventType,
  type ThemePreference,
  type UserPreferences,
} from '../lib/storage.ts';
import { getUnifiedProjectVersions, modrinthResolverProvider } from '../lib/modrinthClient.ts';
import { triggerBlobDownload } from '../lib/format.ts';
import { initAudioAutoUnlock, playSound, syncSoundSettings } from '../lib/sound.ts';
import { canShowSupportReminder } from '../data/creator.ts';

export type NavRoute =
  | 'overview'
  | 'explore'
  | 'ai-builder'
  | 'modpacks'
  | 'guide'
  | 'my-mods'
  | 'doctor'
  | 'boost'
  | 'sync'
  | 'compare'
  | 'downloads'
  | 'settings'
  | 'developer'
  | 'about'
  | 'creator'
  | 'auth';

export interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  tone: 'success' | 'error' | 'info' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
  timestamp: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail?: string;
  tone: ToastMessage['tone'];
  timestamp: string;
  read: boolean;
}

interface UndoBufferEntry {
  packId: string;
  label: string;
  mods: PackModEntry[];
  minecraftVersion: string;
  loader: ModLoader;
  validationStatus: Modpack['validationStatus'];
}

interface WorkspaceContextValue {
  hydrated: boolean;
  route: NavRoute;
  setRoute: (route: NavRoute) => void;
  returnFromCreator: () => void;
  previousRouteBeforeCreator: NavRoute | null;
  toggleMute: () => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;

  // Detail modal
  detailProjectId: string | null;
  openProjectDetail: (idOrSlug: string) => void;
  closeProjectDetail: () => void;

  // Contextual Add-to-Pack preview drawer
  addDrawerProject: ModProjectSummary | null;
  openAddDrawer: (project: ModProjectSummary) => void;
  closeAddDrawer: () => void;

  // Command palette (Ctrl+K)
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;

  // Onboarding modal
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;

  // Create pack modal
  createPackOpen: boolean;
  setCreatePackOpen: (open: boolean) => void;
  createPackKind: 'singleplayer' | 'multiplayer';
  setCreatePackKind: (kind: 'singleplayer' | 'multiplayer') => void;

  // Play & Export modal
  playExportPackId: string | null;
  openPlayExportModal: (packId?: string) => void;
  closePlayExportModal: () => void;

  // Feedback & tasteful 14-day gated support reminder
  feedbackOpen: boolean;
  setFeedbackOpen: (open: boolean) => void;
  supportReminderReason: string | null;
  dismissSupportReminder: (permanent?: boolean) => void;
  maybeTriggerSupportReminder: (reason: string) => void;

  // Compare selection
  compareProjectIds: string[];
  toggleCompareProject: (id: string) => void;

  // Persisted workspace data
  modpacks: Modpack[];
  selectedPack: Modpack | null;
  selectPack: (packId: string | null) => void;
  favorites: string[];
  collections: ModCollection[];
  recentSearches: string[];
  savedSearches: SavedSearch[];
  downloadHistory: DownloadHistoryItem[];
  recall: Record<string, RecallEntry>;
  recentVisited: ModxStateBlob['recentVisited'];
  completedObjectives: Record<string, string[]>;
  aiDraftPrompt: string;
  setAiDraftPrompt: (prompt: string) => void;
  preferences: UserPreferences;
  recentActivity: ModxStateBlob['recentActivity'];

  // Autosave status
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  lastSavedAt: string | null;
  saveError: string | null;
  retrySave: () => void;

  // Target pack for AI Editor / AI Builder context-aware editing
  aiTargetPackId: string | null;
  setAiTargetPackId: (id: string | null) => void;
  openAiEditorForPack: (packId: string) => void;

  // Actions
  createModpack: (input: {
    name: string;
    description?: string;
    minecraftVersion: string;
    loader: ModLoader;
    tags?: string[];
    mods?: PackModEntry[];
    progression?: Modpack['progression'];
    hardwareProfileId?: Modpack['hardwareProfile']['deviceType'];
    allocatedRamMB?: number;
    projectKind?: 'singleplayer' | 'multiplayer';
    serverProfile?: Modpack['serverProfile'];
  }) => Modpack;
  updateModpack: (packId: string, updater: (pack: Modpack) => Modpack, snapshotLabel?: string) => void;
  replaceModpack: (updatedPack: Modpack, activityLabel?: string, activityDetail?: string) => void;
  duplicateModpack: (packId: string) => void;
  deleteModpack: (packId: string) => void;
  restoreSnapshot: (packId: string, snapshotId: string) => void;
  undoLastPackEdit: () => void;

  addProjectToPack: (
    packId: string | null,
    project: ModProjectSummary,
    explicitVersion?: ModVersion,
    options?: { resolveDeps?: boolean; installedAs?: PackModEntry['installedAs']; silentUndo?: boolean }
  ) => Promise<{ ok: boolean; message: string; resolution?: ResolutionResult }>;
  removeModFromPack: (packId: string, projectId: string) => void;
  runPackResolution: (packId: string) => Promise<ResolutionResult | null>;
  exportPackMrpack: (pack: Modpack, mode?: 'full' | 'client' | 'server', customMods?: PackModEntry[]) => Promise<boolean>;

  toggleFavorite: (projectId: string) => void;
  createCollection: (name: string, description?: string) => void;
  renameCollection: (collectionId: string, name: string, description?: string) => void;
  addToCollection: (collectionId: string, projectId: string) => void;
  removeFromCollection: (collectionId: string, projectId: string) => void;
  deleteCollection: (collectionId: string) => void;

  recordRecallEvent: (
    project: {
      id: string;
      slug: string;
      title: string;
      author?: string;
      iconUrl?: string | null;
      provider: ProviderId;
    },
    event: RecallEventType
  ) => void;
  setRecallFamiliarity: (projectId: string, familiarity: FamiliarityLevel | undefined) => void;
  setRecallNote: (projectId: string, note: string) => void;
  deleteRecallEntry: (projectId: string) => void;
  clearRecallHistory: () => void;
  toggleObjectiveCompleted: (packId: string, objectiveId: string) => void;

  addRecentSearch: (query: string) => void;
  addSavedSearch: (item: Omit<SavedSearch, 'id' | 'createdAt'>) => void;
  removeSavedSearch: (id: string) => void;
  recordDownload: (item: Omit<DownloadHistoryItem, 'id' | 'createdAt'>) => void;

  updatePreferences: (patch: Partial<UserPreferences>) => void;
  setTheme: (theme: ThemePreference) => void;
  setAccentTheme: (accentTheme: AccentThemeId) => void;
  resetAllLocalData: () => Promise<void>;

  // Notifications
  toasts: ToastMessage[];
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  pushToast: (
    title: string,
    tone?: ToastMessage['tone'],
    detail?: string,
    action?: { label: string; onClick: () => void }
  ) => void;
  dismissToast: (id: string) => void;

  // Exportable JSON snapshot for Settings > Privacy
  exportWorkspaceJson: () => string;
  importWorkspaceBackupJson: (raw: string) => { ok: boolean; message: string; importedPacks: number };
  activeExportCount: number;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const VALID_ROUTES: NavRoute[] = [
  'overview',
  'explore',
  'ai-builder',
  'modpacks',
  'guide',
  'my-mods',
  'doctor',
  'boost',
  'sync',
  'compare',
  'downloads',
  'settings',
  'developer',
  'about',
  'creator',
  'auth',
];

function getRouteFromLocation(): NavRoute {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!path) return 'overview';
  if (VALID_ROUTES.includes(path as NavRoute)) return path as NavRoute;
  return 'overview';
}

const ROUTE_TITLES: Record<NavRoute, string> = {
  overview: 'MODX — Minecraft Modding. Without Limits.',
  explore: 'Explore Mods — MODX',
  'ai-builder': 'AI Modpack Builder — MODX',
  modpacks: 'My Modpacks — MODX Studio',
  guide: 'Guide & Journey — MODX',
  'my-mods': 'My Mods & Recall — MODX',
  doctor: 'MODX Doctor — Crash Diagnosis',
  boost: 'MODX Boost — Hardware Optimization',
  sync: 'MODX Sync — Cross-Device Multiplayer',
  compare: 'Compare — MODX',
  downloads: 'Downloads & Exports — MODX',
  settings: 'Settings — MODX',
  developer: 'Developer Center — MODX',
  about: 'About MODX — Mission & Open Source',
  creator: 'Hasith Chimmiri (CreativeOG123) — Creator & Developer of MODX',
  auth: 'Sign In — MODX',
};

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ModxStateBlob>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [route, setRouteState] = useState<NavRoute>(() => getRouteFromLocation());
  const [globalSearch, setGlobalSearch] = useState('');
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const [addDrawerProject, setAddDrawerProject] = useState<ModProjectSummary | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [createPackOpen, setCreatePackOpen] = useState(false);
  const [createPackKind, setCreatePackKind] = useState<'singleplayer' | 'multiplayer'>('singleplayer');
  const [playExportPackId, setPlayExportPackId] = useState<string | null>(null);
  const openPlayExportModal = useCallback((packId?: string) => {
    setPlayExportPackId(packId ?? '__selected__');
  }, []);
  const closePlayExportModal = useCallback(() => setPlayExportPackId(null), []);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [supportReminderReason, setSupportReminderReason] = useState<string | null>(null);
  const [compareProjectIds, setCompareProjectIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeExportCount, setActiveExportCount] = useState(0);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [aiTargetPackId, setAiTargetPackId] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const stateRef = useRef<ModxStateBlob>(state);
  stateRef.current = state;
  const undoBufferRef = useRef<UndoBufferEntry | null>(null);
  const previousRouteRef = useRef<NavRoute | null>(null);
  const previousScrollYRef = useRef<number>(0);

  const persistStateNow = useCallback(async (snapshot: ModxStateBlob) => {
    setSaveStatus('saving');
    setSaveError(null);
    try {
      await saveWorkspaceState(snapshot);
      setSaveStatus('saved');
      setLastSavedAt(new Date().toISOString());
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Unable to save locally.');
    }
  }, []);

  const retrySave = useCallback(() => {
    void persistStateNow(stateRef.current);
  }, [persistStateNow]);

  // Hydrate from IndexedDB on mount & unlock Web Audio on first user interaction
  useEffect(() => {
    initAudioAutoUnlock();
    loadWorkspaceState().then((loaded) => {
      setState(loaded);
      setHydrated(true);
      setSaveStatus('saved');
      setLastSavedAt(new Date().toISOString());
    });
  }, []);

  // Debounced transactional persist to IndexedDB with accurate status reporting
  useEffect(() => {
    if (!hydrated) return;
    setSaveStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void persistStateNow(state);
    }, 250);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [state, hydrated, persistStateNow]);

  // Apply theme, accent palette, performance mode, reduced motion & sound settings
  useEffect(() => {
    const theme = state.preferences.theme;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', isDark);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isDark ? '#0D1012' : '#F6F8F7');
    };
    apply();
    document.documentElement.setAttribute('data-theme', state.preferences.accentTheme || 'emerald');
    document.documentElement.classList.toggle('reduced-motion', state.preferences.reducedMotion);
    document.documentElement.classList.toggle(
      'perf-minimal',
      state.preferences.performanceMode === 'performance'
    );
    document.documentElement.classList.toggle('density-compact', state.preferences.compactMode);
    syncSoundSettings(state.preferences.sound);
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [
    state.preferences.theme,
    state.preferences.accentTheme,
    state.preferences.reducedMotion,
    state.preferences.performanceMode,
    state.preferences.compactMode,
    state.preferences.sound,
  ]);

  // Sync browser history
  useEffect(() => {
    const onPop = () => {
      const r = getRouteFromLocation();
      setRouteState(r);
      document.title = ROUTE_TITLES[r];
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setRoute = useCallback(
    (next: NavRoute) => {
      if (next === 'creator' && route !== 'creator') {
        previousRouteRef.current = route;
        previousScrollYRef.current = window.scrollY;
      }
      setRouteState(next);
      const targetPath = next === 'overview' ? '/' : `/${next}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      document.title = ROUTE_TITLES[next];
      if (next === 'creator') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      playSound('navigate');
    },
    [route]
  );

  const returnFromCreator = useCallback(() => {
    const dest = previousRouteRef.current && previousRouteRef.current !== 'creator'
      ? previousRouteRef.current
      : 'overview';
    const scrollY = previousScrollYRef.current;
    previousRouteRef.current = null;
    previousScrollYRef.current = 0;
    setRouteState(dest);
    const targetPath = dest === 'overview' ? '/' : `/${dest}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    document.title = ROUTE_TITLES[dest];
    playSound('navigate');
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: scrollY, behavior: 'auto' });
    });
  }, []);

  const toggleMute = useCallback(() => {
    setState((prev) => {
      const nextEnabled = !prev.preferences.sound.enabled;
      const nextSound = {
        ...prev.preferences.sound,
        enabled: nextEnabled,
        userConfigured: true,
      };
      syncSoundSettings(nextSound);
      if (nextEnabled) {
        window.setTimeout(() => playSound('toggle'), 20);
      }
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          sound: nextSound,
        },
      };
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      title: string,
      tone: ToastMessage['tone'] = 'info',
      detail?: string,
      action?: { label: string; onClick: () => void }
    ) => {
      const id = makeId('toast');
      const timestamp = new Date().toISOString();
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          title,
          detail,
          tone,
          timestamp,
          actionLabel: action?.label,
          onAction: action?.onClick,
        },
      ]);
      setNotifications((prev) => [
        { id, title, detail, tone, timestamp, read: false },
        ...prev,
      ].slice(0, 25));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action ? 6500 : 4500);
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const appendActivity = (
    prev: ModxStateBlob,
    label: string,
    detail: string
  ): ModxStateBlob['recentActivity'] => {
    return [
      { id: makeId('act'), label, detail, timestamp: new Date().toISOString() },
      ...prev.recentActivity,
    ].slice(0, 25);
  };

  const recordRecallEvent = useCallback(
    (
      project: {
        id: string;
        slug: string;
        title: string;
        author?: string;
        iconUrl?: string | null;
        provider: ProviderId;
      },
      event: RecallEventType
    ) => {
      if (!state.preferences.recallEnabled) return;
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.recall[project.id];
        const nextEvents = existing?.events.includes(event)
          ? existing.events
          : [...(existing?.events ?? []), event];
        const nextRecall: Record<string, RecallEntry> = {
          ...prev.recall,
          [project.id]: {
            projectId: project.id,
            slug: project.slug,
            title: project.title,
            author: project.author ?? existing?.author,
            iconUrl: project.iconUrl ?? existing?.iconUrl ?? null,
            provider: project.provider,
            events: nextEvents,
            familiarity: existing?.familiarity,
            note: existing?.note,
            lastUpdated: now,
          },
        };
        const nextVisited =
          event === 'viewed'
            ? [
                {
                  projectId: project.id,
                  title: project.title,
                  iconUrl: project.iconUrl ?? existing?.iconUrl ?? null,
                  provider: project.provider,
                  visitedAt: now,
                },
                ...prev.recentVisited.filter((v) => v.projectId !== project.id),
              ].slice(0, 12)
            : prev.recentVisited;
        return { ...prev, recall: nextRecall, recentVisited: nextVisited };
      });
    },
    [state.preferences.recallEnabled]
  );

  const setRecallFamiliarity = useCallback(
    (projectId: string, familiarity: FamiliarityLevel | undefined) => {
      setState((prev) => {
        const existing = prev.recall[projectId];
        if (!existing) return prev;
        return {
          ...prev,
          recall: {
            ...prev.recall,
            [projectId]: { ...existing, familiarity, lastUpdated: new Date().toISOString() },
          },
        };
      });
    },
    []
  );

  const setRecallNote = useCallback((projectId: string, note: string) => {
    setState((prev) => {
      const existing = prev.recall[projectId];
      if (!existing) return prev;
      return {
        ...prev,
        recall: {
          ...prev.recall,
          [projectId]: { ...existing, note, lastUpdated: new Date().toISOString() },
        },
      };
    });
  }, []);

  const deleteRecallEntry = useCallback((projectId: string) => {
    setState((prev) => {
      const next = { ...prev.recall };
      delete next[projectId];
      return {
        ...prev,
        recall: next,
        recentVisited: prev.recentVisited.filter((v) => v.projectId !== projectId),
      };
    });
  }, []);

  const clearRecallHistory = useCallback(() => {
    setState((prev) => ({ ...prev, recall: {}, recentVisited: [] }));
    pushToast('Recall history cleared', 'info');
  }, [pushToast]);

  const toggleObjectiveCompleted = useCallback((packId: string, objectiveId: string) => {
    setState((prev) => {
      const existing = prev.completedObjectives[packId] ?? [];
      const done = existing.includes(objectiveId);
      const next = done ? existing.filter((id) => id !== objectiveId) : [...existing, objectiveId];
      if (!done) playSound('chapterComplete');
      return {
        ...prev,
        completedObjectives: { ...prev.completedObjectives, [packId]: next },
      };
    });
  }, []);

  const setAiDraftPrompt = useCallback((prompt: string) => {
    setState((prev) => ({ ...prev, aiDraftPrompt: prompt }));
  }, []);

  const selectedPack = useMemo(
    () => state.modpacks.find((p) => p.id === state.selectedPackId) ?? state.modpacks[0] ?? null,
    [state.modpacks, state.selectedPackId]
  );

  const selectPack = useCallback((packId: string | null) => {
    setState((prev) => ({ ...prev, selectedPackId: packId }));
  }, []);

  const createModpack = useCallback(
    (input: Parameters<WorkspaceContextValue['createModpack']>[0]): Modpack => {
      const now = new Date().toISOString();
      const preset =
        HARDWARE_PRESETS.find((p) => p.deviceType === (input.hardwareProfileId ?? state.preferences.defaultHardwareProfileId)) ??
        HARDWARE_PRESETS[1];
      const newPack: Modpack = {
        id: makeId('pack'),
        name: input.name.trim(),
        description: input.description?.trim() ?? '',
        minecraftVersion: input.minecraftVersion,
        loader: input.loader,
        tags: input.tags ?? [],
        archived: false,
        favorite: false,
        createdAt: now,
        updatedAt: now,
        hardwareProfile: {
          ...preset,
          allocatedRamMB: input.allocatedRamMB ?? preset.allocatedRamMB,
        },
        mods: input.mods ?? [],
        snapshots: [],
        progression: input.progression,
        validationStatus: input.mods && input.mods.length > 0 ? 'metadata-compatible' : 'unresolved',
        projectKind: input.projectKind ?? 'singleplayer',
        serverProfile: input.serverProfile,
        worlds: [],
        datapacks: [],
        resourcePacks: [],
        shaders: [],
      };
      setState((prev) => ({
        ...prev,
        modpacks: [newPack, ...prev.modpacks],
        selectedPackId: newPack.id,
        recentActivity: appendActivity(
          prev,
          `Created pack "${newPack.name}"`,
          `Minecraft ${newPack.minecraftVersion} · ${newPack.loader}`
        ),
      }));
      playSound('packCreated');
      pushToast(`Created "${newPack.name}"`, 'success');
      return newPack;
    },
    [pushToast, state.preferences.defaultHardwareProfileId]
  );

  const updateModpack = useCallback(
    (packId: string, updater: (pack: Modpack) => Modpack, snapshotLabel?: string) => {
      setState((prev) => ({
        ...prev,
        modpacks: prev.modpacks.map((pack) => {
          if (pack.id !== packId) return pack;
          const snapshots = snapshotLabel
            ? [
                {
                  id: makeId('snap'),
                  createdAt: new Date().toISOString(),
                  description: snapshotLabel,
                  minecraftVersion: pack.minecraftVersion,
                  loader: pack.loader,
                  mods: pack.mods.map((m) => ({ ...m })),
                },
                ...pack.snapshots,
              ].slice(0, 15)
            : pack.snapshots;
          const updated = updater({ ...pack, snapshots });
          return {
            ...updated,
            snapshots,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    []
  );

  const replaceModpack = useCallback(
    (updatedPack: Modpack, activityLabel?: string, activityDetail?: string) => {
      setState((prev) => ({
        ...prev,
        modpacks: prev.modpacks.map((p) =>
          p.id === updatedPack.id ? { ...updatedPack, updatedAt: new Date().toISOString() } : p
        ),
        selectedPackId: updatedPack.id,
        recentActivity: activityLabel
          ? appendActivity(prev, activityLabel, activityDetail ?? updatedPack.name)
          : prev.recentActivity,
      }));
    },
    []
  );

  const openAiEditorForPack = useCallback(
    (packId: string) => {
      setAiTargetPackId(packId);
      setState((prev) => ({ ...prev, selectedPackId: packId }));
      setRoute('ai-builder');
    },
    [setRoute]
  );

  const undoLastPackEdit = useCallback(() => {
    const entry = undoBufferRef.current;
    if (!entry) return;
    undoBufferRef.current = null;
    setState((prev) => ({
      ...prev,
      modpacks: prev.modpacks.map((pack) =>
        pack.id === entry.packId
          ? {
              ...pack,
              mods: entry.mods,
              minecraftVersion: entry.minecraftVersion,
              loader: entry.loader,
              validationStatus: entry.validationStatus,
              updatedAt: new Date().toISOString(),
            }
          : pack
      ),
      recentActivity: appendActivity(prev, `Undid: ${entry.label}`, 'Restored previous mod list'),
    }));
    pushToast('Change undone', 'info', entry.label);
  }, [pushToast]);

  const duplicateModpack = useCallback(
    (packId: string) => {
      setState((prev) => {
        const source = prev.modpacks.find((p) => p.id === packId);
        if (!source) return prev;
        const now = new Date().toISOString();
        const copy: Modpack = {
          ...source,
          id: makeId('pack'),
          name: `${source.name} (Copy)`,
          createdAt: now,
          updatedAt: now,
          mods: source.mods.map((m) => ({ ...m })),
          snapshots: [],
        };
        return {
          ...prev,
          modpacks: [copy, ...prev.modpacks],
          selectedPackId: copy.id,
          recentActivity: appendActivity(prev, `Duplicated "${source.name}"`, copy.name),
        };
      });
      playSound('packCreated');
      pushToast('Modpack duplicated', 'success');
    },
    [pushToast]
  );

  const deleteModpack = useCallback(
    (packId: string) => {
      setState((prev) => {
        const target = prev.modpacks.find((p) => p.id === packId);
        const remaining = prev.modpacks.filter((p) => p.id !== packId);
        return {
          ...prev,
          modpacks: remaining,
          selectedPackId: prev.selectedPackId === packId ? remaining[0]?.id ?? null : prev.selectedPackId,
          recentActivity: target
            ? appendActivity(prev, `Deleted pack "${target.name}"`, 'Removed from local workspace')
            : prev.recentActivity,
        };
      });
      playSound('removeMod');
      pushToast('Modpack deleted', 'info');
    },
    [pushToast]
  );

  const restoreSnapshot = useCallback(
    (packId: string, snapshotId: string) => {
      setState((prev) => ({
        ...prev,
        modpacks: prev.modpacks.map((pack) => {
          if (pack.id !== packId) return pack;
          const snap = pack.snapshots.find((s) => s.id === snapshotId);
          if (!snap) return pack;
          const backupBeforeRestore = {
            id: makeId('snap'),
            createdAt: new Date().toISOString(),
            description: `Before restoring "${snap.description}"`,
            minecraftVersion: pack.minecraftVersion,
            loader: pack.loader,
            mods: pack.mods.map((m) => ({ ...m })),
          };
          return {
            ...pack,
            minecraftVersion: snap.minecraftVersion,
            loader: snap.loader,
            mods: snap.mods.map((m) => ({ ...m })),
            snapshots: [backupBeforeRestore, ...pack.snapshots].slice(0, 15),
            updatedAt: new Date().toISOString(),
            validationStatus: 'unresolved',
          };
        }),
        recentActivity: appendActivity(prev, 'Restored modpack snapshot', 'Rollback completed'),
      }));
      playSound('resolveSuccess');
      pushToast('Snapshot restored', 'success', 'Previous state backed up automatically.');
    },
    [pushToast]
  );

  const runPackResolution = useCallback(
    async (packId: string): Promise<ResolutionResult | null> => {
      const target = state.modpacks.find((p) => p.id === packId);
      if (!target) return null;
      const result = await resolveModpack(
        {
          minecraftVersion: target.minecraftVersion,
          loader: target.loader,
          mods: target.mods,
        },
        modrinthResolverProvider
      );
      setState((prev) => ({
        ...prev,
        modpacks: prev.modpacks.map((p) => {
          if (p.id !== packId) return p;
          const disabledMods = p.mods.filter((m) => !m.enabled);
          return {
            ...p,
            mods: [...result.resolvedMods, ...disabledMods],
            validationStatus: result.status,
            lastValidatedAt: result.resolvedAt,
            updatedAt: new Date().toISOString(),
          };
        }),
        recentActivity: appendActivity(
          prev,
          `Validated "${target.name}"`,
          `${result.resolvedMods.length} active · ${result.conflicts.filter((c) => c.severity === 'error').length} conflict(s)`
        ),
      }));
      if (result.conflicts.some((c) => c.severity === 'error')) {
        playSound('error');
      } else {
        playSound('resolveSuccess');
      }
      return result;
    },
    [state.modpacks]
  );

  const addProjectToPack = useCallback(
    async (
      packId: string | null,
      project: ModProjectSummary,
      explicitVersion?: ModVersion,
      options?: { resolveDeps?: boolean; installedAs?: PackModEntry['installedAs']; silentUndo?: boolean }
    ): Promise<{ ok: boolean; message: string; resolution?: ResolutionResult }> => {
      let targetPack = state.modpacks.find((p) => p.id === (packId ?? selectedPack?.id)) ?? null;
      if (!targetPack) {
        targetPack = createModpack({
          name: `${project.title} Pack`,
          description: `Started with ${project.title}.`,
          minecraftVersion: state.preferences.defaultMcVersion,
          loader: state.preferences.defaultLoader,
        });
      }

      undoBufferRef.current = {
        packId: targetPack.id,
        label: `Added ${project.title}`,
        mods: targetPack.mods.map((m) => ({ ...m })),
        minecraftVersion: targetPack.minecraftVersion,
        loader: targetPack.loader,
        validationStatus: targetPack.validationStatus,
      };

      try {
        let chosen = explicitVersion;
        if (!chosen) {
          const compatible = await getUnifiedProjectVersions(project.id, {
            loaders:
              project.project_type === 'resourcepack' || project.project_type === 'shader'
                ? undefined
                : [targetPack.loader],
            gameVersions: [targetPack.minecraftVersion],
          });
          if (compatible.length === 0) {
            const msg = `No ${targetPack.loader} release of ${project.title} found for Minecraft ${targetPack.minecraftVersion}.`;
            playSound('error');
            pushToast('Incompatible version', 'warning', msg);
            return { ok: false, message: msg };
          }
          chosen = compatible.find((v) => v.version_type === 'release') ?? compatible[0];
        }

        const primaryFile = chosen.files.find((f) => f.primary) ?? chosen.files[0];
        const entry: PackModEntry = {
          projectId: project.id,
          slug: project.slug,
          title: project.title,
          author: project.author,
          iconUrl: project.icon_url,
          projectType: project.project_type,
          categories: project.categories ?? [],
          provider: project.provider,
          versionId: chosen.id,
          versionNumber: chosen.version_number,
          versionType: chosen.version_type,
          fileName: primaryFile?.filename ?? `${project.slug}-${chosen.version_number}.jar`,
          fileSize: primaryFile?.size ?? 0,
          downloadUrl: primaryFile?.url ?? '',
          hashes: primaryFile?.hashes ?? {},
          clientSide: project.client_side,
          serverSide: project.server_side,
          enabled: true,
          pinned: Boolean(explicitVersion),
          installedAs: options?.installedAs ?? 'user',
          requiredBy: [],
          dependencies: chosen.dependencies ?? [],
          compatibilityStatus: 'metadata-compatible',
          gameVersions: chosen.game_versions,
          loaders: chosen.loaders,
          datePublished: chosen.date_published,
          license: project.license,
          distributionRestricted: project.distributionRestricted || !primaryFile?.url,
          externalUrl: project.externalUrl,
        };

        const existingWithout = targetPack.mods.filter((m) => m.projectId !== project.id);
        const nextMods = [...existingWithout, entry];

        let resolution: ResolutionResult | undefined;
        if (options?.resolveDeps !== false) {
          resolution = await resolveModpack(
            {
              minecraftVersion: targetPack.minecraftVersion,
              loader: targetPack.loader,
              mods: nextMods,
            },
            modrinthResolverProvider
          );
        }

        const finalMods = resolution
          ? [...resolution.resolvedMods, ...nextMods.filter((m) => !m.enabled)]
          : nextMods;

        const targetId = targetPack.id;
        setState((prev) => ({
          ...prev,
          modpacks: prev.modpacks.map((p) => {
            if (p.id !== targetId) return p;
            return {
              ...p,
              mods: finalMods,
              validationStatus: resolution?.status ?? 'unresolved',
              lastValidatedAt: resolution?.resolvedAt ?? p.lastValidatedAt,
              updatedAt: new Date().toISOString(),
            };
          }),
          recentActivity: appendActivity(
            prev,
            `Added ${project.title} (${chosen!.version_number})`,
            resolution && resolution.addedDependencies.length > 0
              ? `To ${targetPack!.name} · +${resolution.addedDependencies.length} required dep(s)`
              : `To ${targetPack!.name}`
          ),
        }));

        recordRecallEvent(
          {
            id: project.id,
            slug: project.slug,
            title: project.title,
            author: project.author,
            iconUrl: project.icon_url,
            provider: project.provider,
          },
          'added'
        );

        const depNote =
          resolution && resolution.addedDependencies.length > 0
            ? `Resolved ${resolution.addedDependencies.length} required dependency(ies).`
            : undefined;
        playSound('addMod');
        pushToast(
          `Added ${project.title}`,
          'success',
          depNote,
          options?.silentUndo ? undefined : { label: 'Undo', onClick: undoLastPackEdit }
        );
        return { ok: true, message: `Added ${project.title}`, resolution };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to add mod to modpack.';
        playSound('error');
        pushToast('Add failed', 'error', msg);
        return { ok: false, message: msg };
      }
    },
    [
      createModpack,
      pushToast,
      recordRecallEvent,
      selectedPack,
      state.modpacks,
      state.preferences.defaultLoader,
      state.preferences.defaultMcVersion,
      undoLastPackEdit,
    ]
  );

  const removeModFromPack = useCallback(
    (packId: string, projectId: string) => {
      const target = state.modpacks.find((p) => p.id === packId);
      const removedMod = target?.mods.find((m) => m.projectId === projectId);
      if (target) {
        undoBufferRef.current = {
          packId: target.id,
          label: `Removed ${removedMod?.title ?? 'mod'}`,
          mods: target.mods.map((m) => ({ ...m })),
          minecraftVersion: target.minecraftVersion,
          loader: target.loader,
          validationStatus: target.validationStatus,
        };
      }
      updateModpack(
        packId,
        (pack) => ({
          ...pack,
          mods: pack.mods.filter((m) => m.projectId !== projectId),
          validationStatus: 'unresolved',
        }),
        'Before removing mod'
      );
      if (removedMod) {
        recordRecallEvent(
          {
            id: removedMod.projectId,
            slug: removedMod.slug,
            title: removedMod.title,
            author: removedMod.author,
            iconUrl: removedMod.iconUrl,
            provider: removedMod.provider,
          },
          'removed'
        );
      }
      playSound('removeMod');
      pushToast(
        removedMod ? `Removed ${removedMod.title}` : 'Removed from modpack',
        'info',
        undefined,
        { label: 'Undo', onClick: undoLastPackEdit }
      );
    },
    [pushToast, recordRecallEvent, state.modpacks, undoLastPackEdit, updateModpack]
  );

  const recordDownload = useCallback((item: Omit<DownloadHistoryItem, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      downloadHistory: [
        { ...item, id: makeId('dl'), createdAt: new Date().toISOString() },
        ...prev.downloadHistory,
      ].slice(0, 50),
    }));
  }, []);

  const exportPackMrpack = useCallback(
    async (pack: Modpack, mode: 'full' | 'client' | 'server' = 'full', customMods?: PackModEntry[]) => {
      setActiveExportCount((c) => c + 1);
      try {
        const { blob, fileName, validation } = await exportMrpackBlob(pack, mode, customMods);
        if (!validation.valid) {
          playSound('error');
          pushToast('Export blocked by validation errors', 'error', validation.errors[0]);
          recordDownload({
            packId: pack.id,
            packName: pack.name,
            fileName,
            format: `.mrpack (${mode})`,
            sizeBytes: 0,
            status: 'failed',
            error: validation.errors.join(' '),
          });
          return false;
        }
        triggerBlobDownload(blob, fileName);
        recordDownload({
          packId: pack.id,
          packName: pack.name,
          fileName,
          format: `.mrpack (${mode})`,
          sizeBytes: blob.size,
          status: 'completed',
        });
        playSound('downloadComplete');
        pushToast(`Exported ${fileName}`, 'success', validation.warnings[0]);
        if (
          canShowSupportReminder({
            dismissed: state.preferences.supportRemindersDismissed,
            lastShownAt: state.preferences.lastSupportReminderAt,
          })
        ) {
          setState((prev) => ({
            ...prev,
            preferences: { ...prev.preferences, lastSupportReminderAt: new Date().toISOString() },
          }));
          setSupportReminderReason(`Your modpack "${pack.name}" exported cleanly.`);
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Export failed.';
        playSound('error');
        pushToast('Export failed', 'error', msg);
        return false;
      } finally {
        setActiveExportCount((c) => Math.max(0, c - 1));
      }
    },
    [pushToast, recordDownload]
  );

  const toggleFavorite = useCallback((projectId: string) => {
    setState((prev) => {
      const exists = prev.favorites.includes(projectId);
      return {
        ...prev,
        favorites: exists ? prev.favorites.filter((id) => id !== projectId) : [projectId, ...prev.favorites],
      };
    });
    playSound('toggle');
  }, []);

  const createCollection = useCallback((name: string, description = '') => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      collections: [
        { id: makeId('col'), name: name.trim(), description: description.trim(), projectIds: [], createdAt: now, updatedAt: now },
        ...prev.collections,
      ],
    }));
    playSound('packCreated');
  }, []);

  const renameCollection = useCallback((collectionId: string, name: string, description = '') => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === collectionId
          ? { ...c, name: name.trim() || c.name, description: description.trim(), updatedAt: new Date().toISOString() }
          : c
      ),
    }));
  }, []);

  const addToCollection = useCallback((collectionId: string, projectId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === collectionId && !c.projectIds.includes(projectId)
          ? { ...c, projectIds: [...c.projectIds, projectId], updatedAt: new Date().toISOString() }
          : c
      ),
    }));
  }, []);

  const removeFromCollection = useCallback((collectionId: string, projectId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === collectionId
          ? { ...c, projectIds: c.projectIds.filter((id) => id !== projectId), updatedAt: new Date().toISOString() }
          : c
      ),
    }));
  }, []);

  const deleteCollection = useCallback((collectionId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== collectionId),
    }));
  }, []);

  const addRecentSearch = useCallback((query: string) => {
    const q = query.trim();
    if (q.length < 2) return;
    setState((prev) => ({
      ...prev,
      recentSearches: [q, ...prev.recentSearches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 12),
    }));
  }, []);

  const addSavedSearch = useCallback(
    (item: Omit<SavedSearch, 'id' | 'createdAt'>) => {
      setState((prev) => ({
        ...prev,
        savedSearches: [{ ...item, id: makeId('srch'), createdAt: new Date().toISOString() }, ...prev.savedSearches],
      }));
      playSound('addMod');
      pushToast('Search saved', 'success');
    },
    [pushToast]
  );

  const removeSavedSearch = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedSearches: prev.savedSearches.filter((s) => s.id !== id),
    }));
  }, []);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const setTheme = useCallback((theme: ThemePreference) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, theme },
    }));
  }, []);

  const setAccentTheme = useCallback((accentTheme: AccentThemeId) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, accentTheme },
    }));
    playSound('toggle');
  }, []);

  const toggleCompareProject = useCallback(
    (id: string) => {
      setCompareProjectIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= 2) {
          pushToast('Compare list updated', 'info', 'Comparing the two most recently selected projects.');
          return [prev[1], id];
        }
        return [...prev, id];
      });
    },
    [pushToast]
  );

  const resetAllLocalData = useCallback(async () => {
    await clearWorkspaceState();
    setState({ ...EMPTY_STATE, preferences: { ...DEFAULT_PREFERENCES, onboardingSkipped: true, introSeen: true } });
    pushToast('Local workspace data cleared', 'info');
  }, [pushToast]);

  const exportWorkspaceJson = useCallback(() => JSON.stringify(state, null, 2), [state]);

  const importWorkspaceBackupJson = useCallback(
    (raw: string): { ok: boolean; message: string; importedPacks: number } => {
      try {
        const parsed = JSON.parse(raw) as Partial<ModxStateBlob>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.modpacks)) {
          return { ok: false, message: 'Invalid backup JSON: missing modpacks array.', importedPacks: 0 };
        }
        const incoming = parsed.modpacks.filter(
          (p): p is Modpack => Boolean(p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string')
        );
        if (incoming.length === 0) {
          return { ok: false, message: 'Backup contains no valid modpacks.', importedPacks: 0 };
        }
        let importedCount = 0;
        setState((prev) => {
          const existingIds = new Set(prev.modpacks.map((m) => m.id));
          const mergedPacks = [...prev.modpacks];
          for (const pack of incoming) {
            if (existingIds.has(pack.id)) {
              // Non-destructive import: preserve existing pack and add restored copy
              mergedPacks.unshift({
                ...pack,
                id: makeId('pack'),
                name: `${pack.name} (Restored)`,
                updatedAt: new Date().toISOString(),
              });
            } else {
              mergedPacks.unshift(pack);
            }
            importedCount += 1;
          }
          return {
            ...prev,
            modpacks: mergedPacks,
            selectedPackId: mergedPacks[0]?.id ?? prev.selectedPackId,
            recentActivity: appendActivity(prev, `Restored backup`, `Imported ${importedCount} modpack(s)`),
          };
        });
        pushToast(`Restored ${incoming.length} modpack(s)`, 'success', 'Existing projects were kept safe.');
        return { ok: true, message: `Imported ${incoming.length} modpack(s).`, importedPacks: incoming.length };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Unable to parse backup JSON.',
          importedPacks: 0,
        };
      }
    },
    [pushToast]
  );

  const value: WorkspaceContextValue = {
    hydrated,
    route,
    setRoute,
    returnFromCreator,
    previousRouteBeforeCreator: previousRouteRef.current,
    toggleMute,
    globalSearch,
    setGlobalSearch,
    detailProjectId,
    openProjectDetail: (id) => {
      setDetailProjectId(id);
      playSound('panel');
    },
    closeProjectDetail: () => {
      setDetailProjectId(null);
      playSound('panelClose');
    },
    addDrawerProject,
    openAddDrawer: (project) => {
      setAddDrawerProject(project);
      playSound('panel');
    },
    closeAddDrawer: () => {
      setAddDrawerProject(null);
      playSound('panelClose');
    },
    commandPaletteOpen,
    setCommandPaletteOpen,
    onboardingOpen,
    setOnboardingOpen,
    createPackOpen,
    setCreatePackOpen,
    createPackKind,
    setCreatePackKind,
    playExportPackId,
    openPlayExportModal,
    closePlayExportModal,
    feedbackOpen,
    setFeedbackOpen,
    supportReminderReason,
    dismissSupportReminder: (permanent = false) => {
      setSupportReminderReason(null);
      if (permanent) {
        updatePreferences({ supportRemindersDismissed: true });
      }
    },
    maybeTriggerSupportReminder: (reason: string) => {
      if (
        canShowSupportReminder({
          dismissed: state.preferences.supportRemindersDismissed,
          lastShownAt: state.preferences.lastSupportReminderAt,
        })
      ) {
        updatePreferences({ lastSupportReminderAt: new Date().toISOString() });
        setSupportReminderReason(reason);
      }
    },
    compareProjectIds,
    toggleCompareProject,
    modpacks: state.modpacks,
    selectedPack,
    selectPack,
    favorites: state.favorites,
    collections: state.collections,
    recentSearches: state.recentSearches,
    savedSearches: state.savedSearches,
    downloadHistory: state.downloadHistory,
    recall: state.recall,
    recentVisited: state.recentVisited,
    completedObjectives: state.completedObjectives,
    aiDraftPrompt: state.aiDraftPrompt,
    setAiDraftPrompt,
    preferences: state.preferences,
    recentActivity: state.recentActivity,
    saveStatus,
    lastSavedAt,
    saveError,
    retrySave,
    aiTargetPackId,
    setAiTargetPackId,
    openAiEditorForPack,
    createModpack,
    updateModpack,
    replaceModpack,
    duplicateModpack,
    deleteModpack,
    restoreSnapshot,
    undoLastPackEdit,
    addProjectToPack,
    removeModFromPack,
    runPackResolution,
    exportPackMrpack,
    toggleFavorite,
    createCollection,
    renameCollection,
    addToCollection,
    removeFromCollection,
    deleteCollection,
    recordRecallEvent,
    setRecallFamiliarity,
    setRecallNote,
    deleteRecallEntry,
    clearRecallHistory,
    toggleObjectiveCompleted,
    addRecentSearch,
    addSavedSearch,
    removeSavedSearch,
    recordDownload,
    updatePreferences,
    setTheme,
    setAccentTheme,
    resetAllLocalData,
    toasts,
    notifications,
    markAllNotificationsRead,
    clearNotifications,
    pushToast,
    dismissToast,
    exportWorkspaceJson,
    importWorkspaceBackupJson,
    activeExportCount,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
