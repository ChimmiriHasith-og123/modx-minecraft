export interface TimelineEntry {
  id: string;
  title: string;
  stageLabel: string;
  description: string;
  status: 'Explored' | 'Built' | 'Active' | 'Planned';
  category: 'Game Dev' | 'Simulation' | 'Platform' | 'Open Source';
}

export interface TechnicalInterest {
  name: string;
  level: 'Exploring' | 'Learning' | 'Practicing' | 'Applied in projects';
  note: string;
}

export interface CreatorProject {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  status: 'Active' | 'Experiment' | 'Concept';
  focus: string[];
  linkRoute?: 'overview';
}

/**
 * Centrally configurable creator identity for the dedicated, non-intrusive /creator page.
 * Keep strictly factual — do not fabricate dates, user counts, ratings, or unverified metrics.
 */
export const CREATOR_PROFILE = {
  fullName: 'Hasith Chimmiri',
  handle: 'CreativeOG123',
  title: 'Independent Creator & Developer of MODX',
  mascotTitle: 'OG — Developer Edition',
  bio: 'I enjoy turning ambitious ideas into playable games, practical tools, and approachable developer software. MODX started from a simple frustration with managing Minecraft mods, dependencies, and cross-device setups—and grew into a local-first modding platform built with real provider metadata and deterministic validation.',
  philosophy:
    'Build tools that respect users: no dark patterns, no fake telemetry, no forced accounts for local workflows, and honest labels whenever something is still evolving.',
  // Public GitHub repository slug (e.g. "owner/repo") when published; empty keeps stats endpoint honest/unconfigured.
  githubRepo: '',
  links: {
    github: '',
    modrinth: 'https://modrinth.com',
    curseforge: 'https://www.curseforge.com/minecraft',
  },
  approvedTimeline: [
    {
      id: 'early-gamedev',
      title: 'Early game dev experiments',
      stageLabel: 'Origin',
      description: 'Learning core mechanics, game loops, UI feedback, and how players interact with small prototypes.',
      status: 'Explored',
      category: 'Game Dev',
    },
    {
      id: 'laptop-empire',
      title: 'Build A Laptop Empire',
      stageLabel: 'Tycoon Prototype',
      description: 'Exploring simulation loops, hardware component trade-offs, and management interface clarity.',
      status: 'Built',
      category: 'Simulation',
    },
    {
      id: 'unreal-experiments',
      title: 'Unreal Engine experiments',
      stageLabel: '3D & Rendering',
      description: 'Testing real-time lighting, environments, Blueprint logic, and performance trade-offs in 3D scenes.',
      status: 'Explored',
      category: 'Game Dev',
    },
    {
      id: 'greenfield-isp',
      title: 'Greenfield ISP Simulator',
      stageLabel: 'Systems Sim',
      description: 'Designing infrastructure routing, capacity planning, and network topology interfaces.',
      status: 'Built',
      category: 'Simulation',
    },
    {
      id: 'modx',
      title: 'MODX',
      stageLabel: 'Current Focus',
      description:
        'Building an independent, open-source Minecraft modding platform uniting Modrinth, CurseForge, deterministic dependency solving, MODX Doctor, and MODX Journey.',
      status: 'Active',
      category: 'Platform',
    },
    {
      id: 'future-oss',
      title: 'Future open-source projects',
      stageLabel: 'Ahead',
      description: 'Continuing to build thoughtful developer utilities, interactive simulations, and community-friendly tools.',
      status: 'Planned',
      category: 'Open Source',
    },
  ] as TimelineEntry[],
  technicalInterests: [
    {
      name: 'TypeScript & React Interfaces',
      level: 'Applied in projects',
      note: 'Component systems, state persistence, accessibility, and responsive layouts.',
    },
    {
      name: 'Minecraft Modding Ecosystem',
      level: 'Applied in projects',
      note: 'Fabric, NeoForge, Forge, Quilt, .mrpack archives, and provider APIs.',
    },
    {
      name: 'Dependency & Graph Logic',
      level: 'Applied in projects',
      note: 'Backtracking resolution, conflict detection, and cross-provider deduplication.',
    },
    {
      name: 'Systems & Simulation Design',
      level: 'Practicing',
      note: 'Balancing clarity, resource constraints, and player feedback loops.',
    },
    {
      name: 'Unreal Engine & Real-time 3D',
      level: 'Exploring',
      note: 'Experimenting with scenes, shaders, and interactive world building.',
    },
    {
      name: 'Java & Launcher Companions',
      level: 'Learning',
      note: 'Investigating lightweight companion bridges for deeper local runtime integration.',
    },
  ] as TechnicalInterest[],
  projects: [
    {
      id: 'modx',
      title: 'MODX',
      subtitle: 'Minecraft Modding Platform',
      description:
        'Unified discovery across Modrinth and CurseForge, deterministic dependency resolution, crash log diagnostics, and offline-ready .mrpack export workflows.',
      status: 'Active',
      focus: ['TypeScript', 'React', 'Express', 'IndexedDB'],
      linkRoute: 'overview',
    },
    {
      id: 'laptop-empire',
      title: 'Build A Laptop Empire',
      subtitle: 'Hardware Tycoon Concept',
      description: 'A simulation experiment focused on balancing parts, thermals, pricing, and clear management dashboards.',
      status: 'Experiment',
      focus: ['Game Design', 'Systems', 'UI'],
    },
    {
      id: 'greenfield-isp',
      title: 'Greenfield ISP Simulator',
      subtitle: 'Network Infrastructure Sim',
      description: 'A systems prototype exploring fiber planning, network bottlenecks, and operational decision-making.',
      status: 'Experiment',
      focus: ['Simulation', 'Networking', 'UX'],
    },
  ] as CreatorProject[],
};

export const OG_EXPRESSIONS = [
  { id: 'default', label: 'Default', usage: 'General branding' },
  { id: 'happy', label: 'Happy', usage: 'Successful actions' },
  { id: 'excited', label: 'Excited', usage: 'New discoveries' },
  { id: 'thinking', label: 'Thinking', usage: 'Resolving & planning' },
  { id: 'confused', label: 'Confused', usage: 'Uncertain metadata' },
  { id: 'sleepy', label: 'Sleepy', usage: 'Idle workspace' },
  { id: 'shocked', label: 'Shocked', usage: 'Unexpected errors' },
  { id: 'cool', label: 'Cool', usage: 'Welcome back' },
  { id: 'annoyed', label: 'Annoyed', usage: 'Failed operations' },
  { id: 'celebrating', label: 'Celebrating', usage: 'Pack completed' },
  { id: 'sad', label: 'Sad', usage: 'Empty results' },
  { id: 'waving', label: 'Waving', usage: 'Onboarding & greetings' },
  { id: 'curious', label: 'Curious', usage: 'About & discovery' },
  { id: 'proud', label: 'Proud', usage: 'Conflict fixed' },
] as const;

export type OgExpression = (typeof OG_EXPRESSIONS)[number]['id'];

export const OG_DIALOGUE: Record<
  'empty' | 'error' | 'export' | 'idle' | 'conflict' | 'creator' | 'greeting',
  string[]
> = {
  empty: [
    'Nothing found here yet — maybe the creepers hid it.',
    'Zero results. Try fewer filters or a broader mod name.',
  ],
  error: [
    'That did not go as planned. Real error details are right above.',
    'Even my crown tilted on that one. Check the message above and retry.',
  ],
  export: [
    'Clean export ready. Double-check your launcher loader before launching.',
    'Packed and verified. Go build something blocky.',
  ],
  idle: [
    'Just guarding the workspace while you pick your next mod.',
    'Psst — press Ctrl+K anytime to jump straight to a mod or command.',
  ],
  conflict: [
    'A few mods disagree right now. The dependency table shows exactly why.',
    'Two mods walked into the same loader. Let us sort out their versions.',
  ],
  creator: [
    'Welcome to the studio corner. I hold the crown; Hasith writes the code.',
    'Fun fact: click my crown to test the wobble physics.',
  ],
  greeting: [
    'Hey! Ready to build something clean today?',
    'No dark patterns, no clutter — just mods.',
  ],
};

export const SUPPORT_REMINDER_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

export function canShowSupportReminder(opts: {
  dismissed: boolean;
  lastShownAt: string | null;
  nowMs?: number;
}): boolean {
  if (opts.dismissed) return false;
  if (!opts.lastShownAt) return true;
  const lastMs = Date.parse(opts.lastShownAt);
  if (!Number.isFinite(lastMs)) return true;
  const now = opts.nowMs ?? Date.now();
  return now - lastMs >= SUPPORT_REMINDER_COOLDOWN_MS;
}
