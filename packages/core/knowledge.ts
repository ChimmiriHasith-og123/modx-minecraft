import { z } from 'zod';
import type { ModLoader, Modpack, ModProjectDetail, PackModEntry } from './schemas.ts';

export const MODX_GUIDE_SCHEMA_VERSION = '1.0.0';

export const GuideObjectiveSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(160),
  description: z.string().max(500).default(''),
  completed: z.boolean().default(false),
  completionSource: z.enum(['manual', 'advancement', 'item']).default('manual'),
  optional: z.boolean().default(false),
  spoiler: z.boolean().default(false),
  prerequisites: z.array(z.string()).default([]),
  relatedModSlugs: z.array(z.string()).default([]),
  verification: z.enum(['metadata-derived', 'user-authored', 'official-doc-link']).default('metadata-derived'),
});
export type GuideObjective = z.infer<typeof GuideObjectiveSchema>;

export const GuideChapterSchema = z.object({
  id: z.string().min(1).max(80),
  order: z.number().int().min(0),
  path: z.enum([
    'foundation',
    'engineering',
    'magic',
    'exploration',
    'combat',
    'farming',
    'building',
    'optimization',
    'endgame',
  ]),
  title: z.string().min(1).max(120),
  summary: z.string().max(600),
  beginnerTip: z.string().max(400).optional(),
  spoiler: z.boolean().default(false),
  prerequisites: z.array(z.string()).default([]),
  relatedModIds: z.array(z.string()).default([]),
  objectives: z.array(GuideObjectiveSchema).default([]),
});
export type GuideChapter = z.infer<typeof GuideChapterSchema>;

export const GuideModEntrySchema = z.object({
  projectId: z.string(),
  slug: z.string(),
  title: z.string(),
  provider: z.enum(['modrinth', 'curseforge', 'github', 'local']),
  versionNumber: z.string(),
  categories: z.array(z.string()).default([]),
  summary: z.string(),
  beginnerIntro: z.string(),
  advancedNote: z.string(),
  multiplayerNote: z.string(),
  links: z.object({
    project: z.string().optional(),
    wiki: z.string().optional(),
    source: z.string().optional(),
    issues: z.string().optional(),
  }),
  verificationStatus: z.enum(['metadata-derived', 'official-doc-link', 'incomplete']),
  lastUpdated: z.string(),
});
export type GuideModEntry = z.infer<typeof GuideModEntrySchema>;

export const ModxGuideBundleSchema = z.object({
  schemaVersion: z.literal(MODX_GUIDE_SCHEMA_VERSION),
  packId: z.string(),
  packName: z.string(),
  minecraftVersion: z.string(),
  loader: z.enum(['fabric', 'forge', 'neoforge', 'quilt']),
  generatedAt: z.string(),
  generator: z.string(),
  notice: z.string(),
  detectedEcosystem: z.object({
    recipeViewers: z.array(z.string()),
    questSystems: z.array(z.string()),
    guideBooks: z.array(z.string()),
  }),
  chapters: z.array(GuideChapterSchema),
  mods: z.array(GuideModEntrySchema),
});
export type ModxGuideBundle = z.infer<typeof ModxGuideBundleSchema>;

export interface ModHowToPlayGuide {
  projectId: string;
  provider: string;
  title: string;
  verificationLabel: string;
  whatItDoes: string;
  whyInstall: string;
  beginnerIntro: string;
  startingRequirements: string[];
  advancedNotes: string[];
  multiplayerNote: string;
  relevantCategories: string[];
  spoilerNote?: string;
  commonMistakes: string[];
  officialLinks: Array<{ label: string; url: string }>;
  uncertainNotice: string;
}

function safeHttps(url?: string | null): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function detectPackEcosystem(mods: PackModEntry[]): ModxGuideBundle['detectedEcosystem'] {
  const tokens = mods.map((m) => `${m.slug} ${m.title}`.toLowerCase());
  const matchAny = (list: Array<{ name: string; re: RegExp }>) =>
    list.filter((item) => tokens.some((t) => item.re.test(t))).map((i) => i.name);

  return {
    recipeViewers: matchAny([
      { name: 'JEI (Just Enough Items)', re: /\bjei\b|just-enough-items/ },
      { name: 'REI (Roughly Enough Items)', re: /\brei\b|roughly-enough-items/ },
      { name: 'EMI', re: /\bemi\b/ },
    ]),
    questSystems: matchAny([
      { name: 'FTB Quests', re: /ftb-?quests/ },
      { name: 'Better Questing', re: /better-?questing/ },
      { name: 'Questlog', re: /questlog/ },
    ]),
    guideBooks: matchAny([
      { name: 'Patchouli', re: /patchouli/ },
      { name: 'Lavender', re: /lavender/ },
      { name: 'GuideME', re: /guideme/ },
    ]),
  };
}

/**
 * Generates an honest, metadata-grounded How-to-Play guide without inventing
 * recipes, item IDs, bosses, or unverified mechanics.
 */
export function buildModHowToPlay(
  project: ModProjectDetail,
  packContext?: { minecraftVersion: string; loader: ModLoader; existingMods: PackModEntry[] }
): ModHowToPlayGuide {
  const cats = (project.categories ?? []).map((c) => c.toLowerCase());
  const isOptimization = cats.some((c) => c.includes('optimization') || c.includes('utility'));
  const isMagic = cats.some((c) => c.includes('magic'));
  const isTech = cats.some((c) => c.includes('tech') || c.includes('automation'));
  const isAdventure = cats.some(
    (c) => c.includes('adventure') || c.includes('worldgen') || c.includes('dungeon') || c.includes('mobs')
  );
  const isFood = cats.some((c) => c.includes('food') || c.includes('farming'));

  const officialLinks: Array<{ label: string; url: string }> = [];
  const wiki = safeHttps(project.wiki_url);
  const source = safeHttps(project.source_url);
  const issues = safeHttps(project.issues_url);
  const discord = safeHttps(project.discord_url);
  if (wiki) officialLinks.push({ label: 'Official wiki / docs', url: wiki });
  if (source) officialLinks.push({ label: 'Source repository', url: source });
  if (issues) officialLinks.push({ label: 'Issue tracker', url: issues });
  if (discord) officialLinks.push({ label: 'Community Discord', url: discord });

  const startingRequirements: string[] = [];
  if (project.loaders?.length) {
    startingRequirements.push(`Requires a compatible loader build (${project.loaders.join(', ')}).`);
  }
  if (packContext) {
    const matchesMc = (project.versions ?? []).includes(packContext.minecraftVersion);
    startingRequirements.push(
      matchesMc
        ? `Lists support for your active pack version (Minecraft ${packContext.minecraftVersion}).`
        : `Verify Minecraft ${packContext.minecraftVersion} support in the Versions tab before launching.`
    );
  }
  startingRequirements.push(
    'Install all required dependencies declared in the Dependencies tab — MODX resolves them automatically when adding to a pack.'
  );

  const advancedNotes: string[] = [];
  if (project.client_side !== 'unknown' || project.server_side !== 'unknown') {
    advancedNotes.push(
      `Environment declaration — Client: ${project.client_side}, Server: ${project.server_side}.`
    );
  }
  if (isOptimization) {
    advancedNotes.push(
      'Optimization mods are usually client-safe or server-safe independently; check the Environment section before installing on dedicated servers.'
    );
  }
  if (isTech) {
    advancedNotes.push(
      'Technology mods often interact with custom modpack recipe tweaks; always verify recipes in-game with JEI, REI, or EMI.'
    );
  }
  if (isMagic) {
    advancedNotes.push(
      'Magic mods frequently provide in-game manuals (e.g. Patchouli). Check the mod description or wiki for the exact entry item.'
    );
  }
  advancedNotes.push(
    'Configuration files are created inside your Minecraft instance config/ directory on first launch.'
  );

  const multiplayerNote =
    project.client_side === 'unsupported'
      ? 'Server-side only: players do not need to install this mod locally to join.'
      : project.server_side === 'unsupported'
      ? 'Client-side only: do not place this mod inside a dedicated server mods/ folder.'
      : project.client_side === 'required' || project.server_side === 'required'
      ? 'Required on matching environments for multiplayer handshakes — keep exact versions synced across server and players.'
      : 'Check the Versions and Official Page to confirm whether this mod must be installed on both client and server.';

  const commonMistakes = [
    'Mixing Fabric, Forge, and NeoForge JAR files in the same instance folder.',
    'Assuming wiki crafting recipes remain unchanged inside heavily customized modpacks.',
    'Skipping required library mods when manually copying JAR files.',
  ];

  let beginnerIntro = `${project.title} by ${project.author} is a ${project.project_type} categorized under ${
    cats.length ? cats.slice(0, 4).join(', ') : 'general Minecraft modding'
  }. Read the Overview tab for the creator's official guide and feature list.`;

  if (isOptimization) {
    beginnerIntro = `${project.title} focuses on improving performance, stability, or quality of life without redesigning core survival progression. Install it alongside compatible libraries and compare your frame stability in your actual world.`;
  } else if (isTech) {
    beginnerIntro = `${project.title} adds technical or automation systems. Start by inspecting its blocks and items in JEI, REI, or EMI in-game so you see the exact recipes active in your modpack.`;
  } else if (isMagic) {
    beginnerIntro = `${project.title} introduces magic-themed gameplay. Look for any in-game guide book referenced on the Overview tab before committing resources.`;
  } else if (isAdventure) {
    beginnerIntro = `${project.title} expands exploration, world generation, or encounters. Back up existing worlds before adding or removing world-generation mods.`;
  } else if (isFood) {
    beginnerIntro = `${project.title} enhances farming or food systems. Check in-game recipe viewers for new crops, cookware, and nutrition interactions.`;
  }

  return {
    projectId: project.id,
    provider: project.provider,
    title: project.title,
    verificationLabel: wiki ? 'Official documentation linked' : 'Derived from verified metadata',
    whatItDoes: project.description || `${project.title} is published on ${project.provider}.`,
    whyInstall: isOptimization
      ? 'Helps reduce overhead or polish gameplay ergonomics based on your hardware profile.'
      : isAdventure
      ? 'Adds fresh reasons to explore beyond vanilla structures and biomes.'
      : isTech
      ? 'Expands resource processing, logistics, and automation options.'
      : isMagic
      ? 'Introduces thematic spells, rituals, or progression alternatives to vanilla enchanting.'
      : `Extends Minecraft ${project.project_type === 'mod' ? 'gameplay' : project.project_type} according to the creator's documentation.`,
    beginnerIntro,
    startingRequirements,
    advancedNotes,
    multiplayerNote,
    relevantCategories: cats.slice(0, 6),
    spoilerNote: isAdventure
      ? 'Structures, dimensions, and boss encounters listed on the creator wiki may contain progression spoilers.'
      : undefined,
    commonMistakes,
    officialLinks,
    uncertainNotice:
      'MODX never fabricates crafting recipes, item IDs, or boss stats. Confirm exact in-game recipes with JEI/REI/EMI or the linked official documentation.',
  };
}

/**
 * Builds an adaptive branching Journey progression roadmap from actual pack mods.
 * Never fabricates mechanics — ties every chapter honestly to detected categories & mods.
 */
export function buildAdaptiveJourneyChapters(pack: Modpack): GuideChapter[] {
  const enabled = pack.mods.filter((m) => m.enabled);
  const byCat = (pred: (cats: string[], text: string) => boolean) =>
    enabled.filter((m) => {
      const cats = (m.categories ?? []).map((c) => c.toLowerCase());
      const text = `${m.title} ${m.slug}`.toLowerCase();
      return pred(cats, text);
    });

  const optimizationMods = byCat((c) => c.includes('optimization') || c.includes('performance'));
  const techMods = byCat((c, t) => c.includes('technology') || c.includes('automation') || /create|mekanism|applied|thermal/.test(t));
  const magicMods = byCat((c, t) => c.includes('magic') || /ars|botania|thaum|occult|iron.?s.?spell/.test(t));
  const exploreMods = byCat((c, t) => c.includes('worldgen') || c.includes('adventure') || /terralith|yung|dungeon|biomes/.test(t));
  const combatMods = byCat((c, t) => c.includes('equipment') || c.includes('mobs') || /combat|boss|weapon|dragon/.test(t));
  const foodMods = byCat((c, t) => c.includes('food') || c.includes('farming') || /farmer|delight|croptopia/.test(t));
  const buildMods = byCat((c, t) => c.includes('decoration') || c.includes('storage') || /furniture|macaw|storage|sophisticated/.test(t));
  const ecosystem = detectPackEcosystem(enabled);

  const chapters: GuideChapter[] = [];
  let order = 0;

  chapters.push({
    id: 'ch-foundation',
    order: order++,
    path: 'foundation',
    title: 'First Day & Setup',
    summary: `Launch Minecraft ${pack.minecraftVersion} (${pack.loader}), confirm keybinds, and inspect your active mods.`,
    beginnerTip:
      ecosystem.recipeViewers.length > 0
        ? `Open your inventory to use ${ecosystem.recipeViewers.join(' / ')} for exact in-game recipes.`
        : 'Consider installing JEI, REI, or EMI so you can inspect active mod recipes directly in-game.',
    spoiler: false,
    prerequisites: [],
    relatedModIds: optimizationMods.slice(0, 5).map((m) => m.projectId),
    objectives: [
      {
        id: 'obj-verify-launch',
        title: `Create a backup world and verify ${pack.name} boots cleanly`,
        description: 'Confirm controls, video settings, and allocated RAM before committing to a long-term save.',
        completed: false,
        completionSource: 'manual',
        optional: false,
        spoiler: false,
        prerequisites: [],
        relatedModSlugs: optimizationMods.slice(0, 3).map((m) => m.slug),
        verification: 'metadata-derived',
      },
      {
        id: 'obj-shelter',
        title: 'Establish a starter shelter and basic storage',
        description: 'Gather wood, stone, coal, and food to anchor your first base.',
        completed: false,
        completionSource: 'manual',
        optional: false,
        spoiler: false,
        prerequisites: ['obj-verify-launch'],
        relatedModSlugs: buildMods.slice(0, 3).map((m) => m.slug),
        verification: 'metadata-derived',
      },
    ],
  });

  if (buildMods.length > 0 || foodMods.length > 0) {
    chapters.push({
      id: 'ch-homestead',
      order: order++,
      path: foodMods.length >= buildMods.length ? 'farming' : 'building',
      title: 'Base, Storage & Sustenance',
      summary: `Expand your homestead using ${[...buildMods, ...foodMods].slice(0, 4).map((m) => m.title).join(', ')}.`,
      beginnerTip: 'Organize modded materials early so crafting upgrades later stays effortless.',
      spoiler: false,
      prerequisites: ['ch-foundation'],
      relatedModIds: [...buildMods, ...foodMods].slice(0, 6).map((m) => m.projectId),
      objectives: [
        ...foodMods.slice(0, 2).map((m) => ({
          id: `obj-food-${m.slug}`,
          title: `Explore farming or cooking features in ${m.title}`,
          description: `Look up ${m.title} entries in your in-game recipe viewer or official documentation.`,
          completed: false,
          completionSource: 'manual' as const,
          optional: true,
          spoiler: false,
          prerequisites: ['obj-shelter'],
          relatedModSlugs: [m.slug],
          verification: 'metadata-derived' as const,
        })),
        ...buildMods.slice(0, 2).map((m) => ({
          id: `obj-build-${m.slug}`,
          title: `Set up building or storage tools from ${m.title}`,
          description: `Check available recipes and configuration options for ${m.title}.`,
          completed: false,
          completionSource: 'manual' as const,
          optional: true,
          spoiler: false,
          prerequisites: ['obj-shelter'],
          relatedModSlugs: [m.slug],
          verification: 'metadata-derived' as const,
        })),
      ],
    });
  }

  if (techMods.length > 0) {
    chapters.push({
      id: 'ch-engineering',
      order: order++,
      path: 'engineering',
      title: 'Engineering & Automation Branch',
      summary: `Detected technology mods: ${techMods.slice(0, 5).map((m) => m.title).join(', ')}.`,
      beginnerTip: 'Start with a single small automated line before scaling power generation across your base.',
      spoiler: false,
      prerequisites: ['ch-foundation'],
      relatedModIds: techMods.map((m) => m.projectId),
      objectives: techMods.slice(0, 4).map((m) => ({
        id: `obj-tech-${m.slug}`,
        title: `Begin starter progression in ${m.title}`,
        description: `Review ${m.title}'s official guide or in-game recipe viewer to build your first machine or power step.`,
        completed: false,
        completionSource: 'manual' as const,
        optional: false,
        spoiler: false,
        prerequisites: ['obj-shelter'],
        relatedModSlugs: [m.slug],
        verification: 'metadata-derived' as const,
      })),
    });
  }

  if (magicMods.length > 0) {
    chapters.push({
      id: 'ch-magic',
      order: order++,
      path: 'magic',
      title: 'Arcane & Magic Branch',
      summary: `Detected magic systems: ${magicMods.slice(0, 5).map((m) => m.title).join(', ')}.`,
      beginnerTip:
        ecosystem.guideBooks.length > 0
          ? `Look for in-game manuals powered by ${ecosystem.guideBooks.join(' / ')}.`
          : 'Check each magic mod’s Overview tab for links to its official guidebook or wiki.',
      spoiler: false,
      prerequisites: ['ch-foundation'],
      relatedModIds: magicMods.map((m) => m.projectId),
      objectives: magicMods.slice(0, 4).map((m) => ({
        id: `obj-magic-${m.slug}`,
        title: `Craft or read the introduction for ${m.title}`,
        description: `Unlock your first tier of spells, rituals, or arcane tools documented by ${m.title}.`,
        completed: false,
        completionSource: 'manual' as const,
        optional: false,
        spoiler: false,
        prerequisites: ['obj-shelter'],
        relatedModSlugs: [m.slug],
        verification: 'metadata-derived' as const,
      })),
    });
  }

  if (exploreMods.length > 0) {
    chapters.push({
      id: 'ch-exploration',
      order: order++,
      path: 'exploration',
      title: 'Exploration & World Discovery',
      summary: `Scout new landscapes and structures from ${exploreMods.slice(0, 5).map((m) => m.title).join(', ')}.`,
      beginnerTip: 'Bring waypoints or a map mod marker and spare beds before venturing into uncharted structures.',
      spoiler: true,
      prerequisites: ['ch-foundation'],
      relatedModIds: exploreMods.map((m) => m.projectId),
      objectives: exploreMods.slice(0, 4).map((m) => ({
        id: `obj-exp-${m.slug}`,
        title: `Discover world content added by ${m.title}`,
        description: 'Explore carefully and mark looted structures to track your world map.',
        completed: false,
        completionSource: 'manual' as const,
        optional: true,
        spoiler: true,
        prerequisites: ['obj-shelter'],
        relatedModSlugs: [m.slug],
        verification: 'metadata-derived' as const,
      })),
    });
  }

  if (combatMods.length > 0) {
    chapters.push({
      id: 'ch-combat',
      order: order++,
      path: 'combat',
      title: 'Combat, Gear & Boss Challenges',
      summary: `Prepare for tougher encounters featuring ${combatMods.slice(0, 5).map((m) => m.title).join(', ')}.`,
      beginnerTip: 'Keep backups of your armor and enchanted gear; check creator wikis before summoning bosses.',
      spoiler: true,
      prerequisites: exploreMods.length > 0 ? ['ch-exploration'] : ['ch-foundation'],
      relatedModIds: combatMods.map((m) => m.projectId),
      objectives: combatMods.slice(0, 4).map((m) => ({
        id: `obj-cmb-${m.slug}`,
        title: `Gear up for challenges from ${m.title}`,
        description: `Review ${m.title}'s official docs for equipment progression and encounter notes.`,
        completed: false,
        completionSource: 'manual' as const,
        optional: true,
        spoiler: true,
        prerequisites: ['obj-shelter'],
        relatedModSlugs: [m.slug],
        verification: 'metadata-derived' as const,
      })),
    });
  }

  // Merge any AI-generated progression stages attached to the pack
  if (pack.progression && pack.progression.length > 0) {
    pack.progression.forEach((stage, idx) => {
      chapters.push({
        id: `ch-pack-${idx}`,
        order: order++,
        path: idx === pack.progression!.length - 1 ? 'endgame' : 'exploration',
        title: `${stage.stage}: ${stage.title}`,
        summary: stage.summary,
        spoiler: idx >= pack.progression!.length - 1,
        prerequisites: idx === 0 ? ['ch-foundation'] : [`ch-pack-${idx - 1}`],
        relatedModIds: [],
        objectives: stage.objectives.map((o, oi) => ({
          id: `obj-pack-${idx}-${oi}`,
          title: o,
          description: 'Generated from your modpack plan — verify exact steps in-game.',
          completed: false,
          completionSource: 'manual',
          optional: false,
          spoiler: idx >= pack.progression!.length - 1,
          prerequisites: oi > 0 ? [`obj-pack-${idx}-${oi - 1}`] : [],
          relatedModSlugs: stage.relatedMods ?? [],
          verification: 'metadata-derived',
        })),
      });
    });
  }

  return chapters;
}

/**
 * Deterministic local "What Should I Do Next?" recommender.
 */
export function getNextStepRecommendations(
  chapters: GuideChapter[],
  completedObjectiveIds: Set<string>,
  preferredPath?: GuideChapter['path']
): Array<{ chapterId: string; chapterTitle: string; objective: GuideObjective; reason: string }> {
  const results: Array<{
    chapterId: string;
    chapterTitle: string;
    objective: GuideObjective;
    reason: string;
  }> = [];

  const sortedChapters = [...chapters].sort((a, b) => {
    if (preferredPath) {
      if (a.path === preferredPath && b.path !== preferredPath) return -1;
      if (b.path === preferredPath && a.path !== preferredPath) return 1;
    }
    return a.order - b.order;
  });

  for (const ch of sortedChapters) {
    for (const obj of ch.objectives) {
      if (completedObjectiveIds.has(obj.id)) continue;
      const prereqsMet = obj.prerequisites.every((pid) => completedObjectiveIds.has(pid));
      if (!prereqsMet) continue;
      results.push({
        chapterId: ch.id,
        chapterTitle: ch.title,
        objective: obj,
        reason:
          preferredPath && ch.path === preferredPath
            ? `Matches your selected ${preferredPath} path with all prerequisites complete.`
            : obj.optional
            ? 'Optional side goal ready whenever you want a change of pace.'
            : 'Next unlocked step in your modpack roadmap.',
      });
      if (results.length >= 4) return results;
    }
  }

  return results;
}

export function buildPortableGuideBundle(
  pack: Modpack,
  completedObjectiveIds: string[] = []
): ModxGuideBundle {
  const completedSet = new Set(completedObjectiveIds);
  const chapters = buildAdaptiveJourneyChapters(pack).map((ch) => ({
    ...ch,
    objectives: ch.objectives.map((o) => ({
      ...o,
      completed: completedSet.has(o.id),
    })),
  }));
  const ecosystem = detectPackEcosystem(pack.mods);

  return {
    schemaVersion: MODX_GUIDE_SCHEMA_VERSION,
    packId: pack.id,
    packName: pack.name,
    minecraftVersion: pack.minecraftVersion,
    loader: pack.loader,
    generatedAt: new Date().toISOString(),
    generator: 'MODX Knowledge Engine 1.0.0',
    notice:
      'Portable offline guide derived from verified pack metadata. MODX does not fabricate crafting recipes or execute code from imported bundles.',
    detectedEcosystem: ecosystem,
    chapters,
    mods: pack.mods
      .filter((m) => m.enabled)
      .map((m) => ({
        projectId: m.projectId,
        slug: m.slug,
        title: m.title,
        provider: m.provider,
        versionNumber: m.versionNumber,
        categories: m.categories ?? [],
        summary: `${m.title} v${m.versionNumber} by ${m.author} (${m.provider}).`,
        beginnerIntro: `Installed as "${m.installedAs}". Inspect its official page or in-game recipe viewer for exact recipes and mechanics.`,
        advancedNote: `Client: ${m.clientSide} · Server: ${m.serverSide} · Status: ${m.compatibilityStatus}.`,
        multiplayerNote:
          m.serverSide === 'unsupported'
            ? 'Client-side only.'
            : m.clientSide === 'unsupported'
            ? 'Server-side only.'
            : 'Verify matching version on server and client.',
        links: {
          project:
            m.provider === 'modrinth'
              ? `https://modrinth.com/${m.projectType}/${m.slug}`
              : m.provider === 'curseforge'
              ? `https://www.curseforge.com/minecraft/mc-mods/${m.slug}`
              : undefined,
        },
        verificationStatus: 'metadata-derived',
        lastUpdated: m.datePublished ?? new Date().toISOString(),
      })),
  };
}

export function validateGuideBundle(raw: unknown): {
  valid: boolean;
  bundle?: ModxGuideBundle;
  errors: string[];
} {
  const parsed = ModxGuideBundleSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    };
  }
  return { valid: true, bundle: parsed.data, errors: [] };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportOfflineHtmlGuide(bundle: ModxGuideBundle): string {
  const chaptersHtml = bundle.chapters
    .map(
      (ch) => `
      <section class="card">
        <div class="eyebrow">${escapeHtml(ch.path)}</div>
        <h2>${escapeHtml(ch.title)}</h2>
        <p>${escapeHtml(ch.summary)}</p>
        ${ch.beginnerTip ? `<p class="tip"><strong>Tip:</strong> ${escapeHtml(ch.beginnerTip)}</p>` : ''}
        <ul>
          ${ch.objectives
            .map(
              (o) =>
                `<li>${o.completed ? '☑' : '☐'} <strong>${escapeHtml(o.title)}</strong>${
                  o.optional ? ' <span class="muted">(optional)</span>' : ''
                }${o.description ? `<br><span class="muted">${escapeHtml(o.description)}</span>` : ''}</li>`
            )
            .join('')}
        </ul>
      </section>`
    )
    .join('\n');

  const modsHtml = bundle.mods
    .map(
      (m) => `
      <tr>
        <td><strong>${escapeHtml(m.title)}</strong><br><span class="muted">${escapeHtml(m.provider)}</span></td>
        <td class="mono">${escapeHtml(m.versionNumber)}</td>
        <td>${escapeHtml(m.multiplayerNote)}</td>
      </tr>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(bundle.packName)} — MODX Offline Guide</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0D1012; color: #F0F4F3; line-height: 1.55; }
    main { max-width: 900px; margin: 0 auto; padding: 32px 20px 64px; }
    h1 { margin: 0 0 8px; font-size: 1.9rem; }
    h2 { margin: 6px 0 8px; font-size: 1.2rem; }
    .meta { color: #9AA7AD; font-size: 0.9rem; margin-bottom: 24px; }
    .card { background: #171C20; border: 1px solid #293138; border-radius: 10px; padding: 18px 20px; margin-bottom: 16px; }
    .eyebrow { color: #38D996; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; }
    .tip { background: rgba(56,217,150,0.08); border: 1px solid rgba(56,217,150,0.25); padding: 10px 12px; border-radius: 6px; font-size: 0.88rem; }
    .muted { color: #8A99A0; font-size: 0.85rem; }
    .mono { font-family: ui-monospace, monospace; font-size: 0.82rem; }
    ul { padding-left: 18px; }
    li { margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #1F262C; }
    th { color: #9AA7AD; font-weight: 600; }
  </style>
</head>
<body>
  <main>
    <div class="eyebrow">MODX Offline Guide</div>
    <h1>${escapeHtml(bundle.packName)}</h1>
    <p class="meta">Minecraft ${escapeHtml(bundle.minecraftVersion)} · ${escapeHtml(bundle.loader)} · ${bundle.mods.length} mod(s) · Generated ${escapeHtml(bundle.generatedAt.slice(0, 10))}</p>
    <p class="muted">${escapeHtml(bundle.notice)}</p>
    ${chaptersHtml}
    <section class="card">
      <div class="eyebrow">Installed Catalog</div>
      <h2>Mod Reference</h2>
      <table>
        <thead><tr><th>Project</th><th>Version</th><th>Environment</th></tr></thead>
        <tbody>${modsHtml}</tbody>
      </table>
    </section>
  </main>
</body>
</html>`;
}

/**
 * Generates a validated, safe vanilla datapack guide containing a pack.mcmeta,
 * root advancement, and written-book JSON function. Never injects untrusted commands.
 */
export function buildVanillaDatapackFiles(bundle: ModxGuideBundle): Record<string, string> {
  const packFormat =
    bundle.minecraftVersion.startsWith('1.21.4') || bundle.minecraftVersion.startsWith('1.21.5')
      ? 61
      : bundle.minecraftVersion.startsWith('1.21')
      ? 48
      : bundle.minecraftVersion.startsWith('1.20.1')
      ? 15
      : 48;

  const sanitizeBookText = (s: string) =>
    s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/["\\]/g, '').slice(0, 220);

  const pages: string[] = [
    JSON.stringify({
      text: `${sanitizeBookText(bundle.packName)}\n\nMinecraft ${sanitizeBookText(bundle.minecraftVersion)}\nLoader: ${sanitizeBookText(bundle.loader)}\nMods: ${bundle.mods.length}\n\nGenerated offline by MODX.`,
    }),
  ];

  for (const ch of bundle.chapters.slice(0, 12)) {
    const objLines = ch.objectives
      .slice(0, 4)
      .map((o) => `- ${sanitizeBookText(o.title).slice(0, 42)}`)
      .join('\n');
    pages.push(
      JSON.stringify({
        text: `${sanitizeBookText(ch.title)}\n\n${sanitizeBookText(ch.summary).slice(0, 110)}\n\n${objLines}`,
      })
    );
  }

  const mcmeta = JSON.stringify(
    {
      pack: {
        pack_format: packFormat,
        description: `MODX Journal Datapack for ${sanitizeBookText(bundle.packName)}`,
      },
    },
    null,
    2
  );

  const advancement = JSON.stringify(
    {
      display: {
        icon: { id: 'minecraft:written_book' },
        title: { text: `${sanitizeBookText(bundle.packName)} Guide` },
        description: { text: 'Open your MODX Journal book to view progression steps.' },
        frame: 'task',
        show_toast: true,
        announce_to_chat: false,
        hidden: false,
      },
      criteria: {
        tick: { trigger: 'minecraft:tick' },
      },
    },
    null,
    2
  );

  const safeTitle = sanitizeBookText(bundle.packName).slice(0, 32) || 'MODX Journal';
  const giveFn = [
    '# Safe MODX Guide written book command (vanilla syntax)',
    '# Note: Datapacks have simpler UI capabilities than a native MODX Companion mod.',
    `give @s minecraft:written_book[written_book_content={title:"${safeTitle}",author:"MODX",pages:[${pages.map((p) => JSON.stringify(p)).join(',')}]}] 1`,
  ].join('\n');

  return {
    'pack.mcmeta': mcmeta,
    'data/modx_guide/advancement/root.json': advancement,
    'data/modx_guide/function/give_journal.mcfunction': giveFn,
    'README.txt': [
      `MODX Datapack Guide for ${bundle.packName}`,
      `Minecraft ${bundle.minecraftVersion} (${bundle.loader})`,
      '',
      'Place this zip inside your world saves/<world>/datapacks/ folder.',
      'Run /function modx_guide:give_journal to receive the written guide book.',
      'Note: Vanilla datapacks cannot read modded internal APIs or custom GUIs; for full UI integration, a native MODX Companion JAR is required (separate Gradle/Java build).',
    ].join('\n'),
  };
}
