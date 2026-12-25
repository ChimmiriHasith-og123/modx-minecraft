import type {
  DownloadHistoryItem,
  HardwareProfile,
  ModCollection,
  ModLoader,
  Modpack,
  ProviderId,
  SavedSearch,
} from '../../packages/core/schemas.ts';
import { DEFAULT_SOUND_SETTINGS, type SoundSettings } from './sound.ts';

export type ThemePreference = 'dark' | 'light' | 'system';

export type AccentThemeId =
  | 'emerald'
  | 'overworld'
  | 'cherry-grove'
  | 'frost'
  | 'nether'
  | 'end'
  | 'deep-dark'
  | 'autumn'
  | 'midnight';

export type PerformanceMode = 'cinematic' | 'balanced' | 'performance';

export type FamiliarityLevel =
  | 'never-played'
  | 'beginner'
  | 'familiar'
  | 'experienced'
  | 'mastered'
  | 'not-interested';

export type RecallEventType =
  | 'viewed'
  | 'saved'
  | 'added'
  | 'downloaded'
  | 'exported'
  | 'removed'
  | 'disliked';

export interface RecallEntry {
  projectId: string;
  slug: string;
  title: string;
  author?: string;
  iconUrl?: string | null;
  provider: ProviderId;
  events: RecallEventType[];
  familiarity?: FamiliarityLevel;
  note?: string;
  lastUpdated: string;
}

export interface UserPreferences {
  theme: ThemePreference;
  accentTheme: AccentThemeId;
  performanceMode: PerformanceMode;
  reducedMotion: boolean;
  compactMode: boolean;
  sidebarCollapsed: boolean;
  catalogView: 'grid' | 'compact' | 'list';
  aiEnabled: boolean;
  externalAiConsent: boolean;
  telemetryEnabled: boolean;
  recallEnabled: boolean;
  defaultMcVersion: string;
  defaultLoader: ModLoader;
  defaultStability: 'release' | 'beta' | 'alpha';
  defaultHardwareProfileId: HardwareProfile['deviceType'];
  defaultAllocatedRamMB: number;
  concurrentDownloads: number;
  onboardingCompleted: boolean;
  onboardingSkipped: boolean;
  introSeen: boolean;
  adsEnabled: boolean; // Disabled by default per spec
  sound: SoundSettings;
  guideSpoilerProtection: boolean;
  guideLevel: 'beginner' | 'experienced';
  hoverPreviewsEnabled: boolean;
  mascotEnabled: boolean;
  mascotReduced: boolean;
  supportRemindersDismissed: boolean;
  lastSupportReminderAt: string | null;
  gameplayGenres: string[];
  experienceLevel: 'new' | 'experienced';
  playStyle: 'solo' | 'multiplayer';
  displayName: string;
  dismissedResumeId: string | null;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  accentTheme: 'emerald',
  performanceMode: 'balanced',
  reducedMotion: false,
  compactMode: false,
  sidebarCollapsed: false,
  catalogView: 'grid',
  aiEnabled: true,
  externalAiConsent: false,
  telemetryEnabled: false,
  recallEnabled: true,
  defaultMcVersion: '1.21.1',
  defaultLoader: 'fabric',
  defaultStability: 'release',
  defaultHardwareProfileId: 'mid-range-pc',
  defaultAllocatedRamMB: 4096,
  concurrentDownloads: 3,
  onboardingCompleted: false,
  onboardingSkipped: false,
  introSeen: false,
  adsEnabled: false,
  sound: DEFAULT_SOUND_SETTINGS,
  guideSpoilerProtection: true,
  guideLevel: 'beginner',
  hoverPreviewsEnabled: true,
  mascotEnabled: true,
  mascotReduced: false,
  supportRemindersDismissed: false,
  lastSupportReminderAt: null,
  gameplayGenres: [],
  experienceLevel: 'new',
  playStyle: 'solo',
  displayName: '',
  dismissedResumeId: null,
};

export interface ModxStateBlob {
  schemaVersion: number;
  modpacks: Modpack[];
  selectedPackId: string | null;
  favorites: string[];
  collections: ModCollection[];
  recentSearches: string[];
  savedSearches: SavedSearch[];
  downloadHistory: DownloadHistoryItem[];
  recall: Record<string, RecallEntry>;
  recentVisited: Array<{ projectId: string; title: string; iconUrl?: string | null; provider: ProviderId; visitedAt: string }>;
  completedObjectives: Record<string, string[]>; // packId -> objectiveId[]
  aiDraftPrompt: string;
  preferences: UserPreferences;
  recentActivity: Array<{
    id: string;
    label: string;
    detail: string;
    timestamp: string;
  }>;
}

export const EMPTY_STATE: ModxStateBlob = {
  schemaVersion: 2,
  modpacks: [],
  selectedPackId: null,
  favorites: [],
  collections: [],
  recentSearches: [],
  savedSearches: [],
  downloadHistory: [],
  recall: {},
  recentVisited: [],
  completedObjectives: {},
  aiDraftPrompt: '',
  preferences: DEFAULT_PREFERENCES,
  recentActivity: [],
};

const DB_NAME = 'modx_workspace_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const STATE_KEY = 'modx_state_v1';

function migrateState(val?: Partial<ModxStateBlob> | null): ModxStateBlob {
  if (!val || typeof val !== 'object') return EMPTY_STATE;
  const prefs = (val.preferences ?? {}) as Partial<UserPreferences>;
  const sound = (prefs.sound ?? {}) as Partial<SoundSettings>;
  return {
    ...EMPTY_STATE,
    ...val,
    schemaVersion: 2,
    modpacks: Array.isArray(val.modpacks) ? val.modpacks : [],
    favorites: Array.isArray(val.favorites) ? val.favorites : [],
    collections: Array.isArray(val.collections) ? val.collections : [],
    recentSearches: Array.isArray(val.recentSearches) ? val.recentSearches : [],
    savedSearches: Array.isArray(val.savedSearches) ? val.savedSearches : [],
    downloadHistory: Array.isArray(val.downloadHistory) ? val.downloadHistory : [],
    recall: val.recall && typeof val.recall === 'object' ? val.recall : {},
    recentVisited: Array.isArray(val.recentVisited) ? val.recentVisited : [],
    completedObjectives:
      val.completedObjectives && typeof val.completedObjectives === 'object'
        ? val.completedObjectives
        : {},
    aiDraftPrompt: typeof val.aiDraftPrompt === 'string' ? val.aiDraftPrompt : '',
    recentActivity: Array.isArray(val.recentActivity) ? val.recentActivity : [],
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...prefs,
      sound: {
        ...DEFAULT_SOUND_SETTINGS,
        ...sound,
        enabled: typeof sound.enabled === 'boolean' ? sound.enabled : DEFAULT_SOUND_SETTINGS.enabled,
        hoverCues: typeof sound.hoverCues === 'boolean' ? sound.hoverCues : DEFAULT_SOUND_SETTINGS.hoverCues,
        masterVolume:
          typeof sound.masterVolume === 'number' && Number.isFinite(sound.masterVolume)
            ? Math.max(0, Math.min(1, sound.masterVolume))
            : DEFAULT_SOUND_SETTINGS.masterVolume,
        categories: {
          ...DEFAULT_SOUND_SETTINGS.categories,
          ...(sound.categories ?? {}),
        },
      },
      gameplayGenres: Array.isArray(prefs.gameplayGenres) ? prefs.gameplayGenres : [],
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadWorkspaceState(): Promise<ModxStateBlob> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(STATE_KEY);
      getReq.onsuccess = () => {
        resolve(migrateState(getReq.result as Partial<ModxStateBlob> | undefined));
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return EMPTY_STATE;
      return migrateState(JSON.parse(raw) as Partial<ModxStateBlob>);
    } catch {
      return EMPTY_STATE;
    }
  }
}

export async function saveWorkspaceState(state: ModxStateBlob): Promise<void> {
  try {
    localStorage.setItem('modx:theme', state.preferences.theme);
    localStorage.setItem('modx:accent', state.preferences.accentTheme);
  } catch {
    // ignore preference mirror quota issues
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
  } catch (idbErr) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (lsErr) {
      throw lsErr instanceof Error ? lsErr : idbErr instanceof Error ? idbErr : new Error('Storage write failed');
    }
  }
}

export async function clearWorkspaceState(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(STATE_KEY);
  } catch {
    // ignore
  }
}
