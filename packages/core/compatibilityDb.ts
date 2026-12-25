import { CompatibilityRuleSchema, type CompatibilityRule, type ModLoader } from './schemas.ts';

/**
 * Open-source MODX compatibility rules database.
 * Every rule explicitly declares its verification status and evidence source.
 * Never present unverified or community-reported entries as guaranteed runtime facts.
 */
const RAW_COMPATIBILITY_RULES: CompatibilityRule[] = [
  {
    id: 'sodium-optifabric',
    projects: ['sodium', 'optifabric'],
    affectedVersions: ['*'],
    minecraftVersions: ['*'],
    loaders: ['fabric', 'quilt'],
    conflictType: 'incompatible',
    title: 'Sodium and OptiFabric conflict',
    description:
      'Sodium and OptiFabric both replace core Minecraft rendering pipelines and are fundamentally incompatible.',
    evidenceSource: 'Modrinth project metadata & Sodium issue tracker',
    suggestedResolution:
      'Remove OptiFabric and use Iris Shaders + Sodium for shaders and performance.',
    verificationStatus: 'provider-declared',
    lastVerified: '2026-01-15',
  },
  {
    id: 'sodium-embeddium-redundancy',
    projects: ['sodium', 'embeddium'],
    affectedVersions: ['*'],
    minecraftVersions: ['*'],
    loaders: ['forge', 'neoforge', 'fabric'],
    conflictType: 'incompatible',
    title: 'Sodium and Embeddium overlap',
    description:
      'Embeddium is a Forge/NeoForge fork of Sodium. Installing both causes duplicate mixin targets and startup crashes.',
    evidenceSource: 'Embeddium & Sodium Modrinth compatibility notes',
    suggestedResolution:
      'Keep only one renderer optimization mod matching your loader (Sodium or Embeddium).',
    verificationStatus: 'provider-declared',
    lastVerified: '2026-02-01',
  },
  {
    id: 'lithium-canary-redundancy',
    projects: ['lithium', 'canary'],
    affectedVersions: ['*'],
    minecraftVersions: ['*'],
    loaders: ['forge', 'neoforge', 'fabric'],
    conflictType: 'redundant',
    title: 'Lithium and Canary overlap',
    description:
      'Canary is a Forge port of Lithium. Running both applies identical tick and game-logic optimizations.',
    evidenceSource: 'Canary project documentation',
    suggestedResolution: 'Use Lithium on Fabric/Quilt/NeoForge, or Canary on legacy Forge.',
    verificationStatus: 'community-reported',
    lastVerified: '2026-01-10',
  },
  {
    id: 'starlight-mc-121',
    projects: ['starlight'],
    affectedVersions: ['*'],
    minecraftVersions: ['1.20', '1.20.1', '1.20.2', '1.20.4', '1.20.6', '1.21', '1.21.1', '1.21.4'],
    loaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    conflictType: 'redundant',
    title: 'Starlight is redundant on Minecraft 1.20+',
    description:
      'Mojang incorporated major lighting engine rewrites in Minecraft 1.20 that replaced most benefits of Starlight.',
    evidenceSource: 'Starlight repository archival notice',
    suggestedResolution: 'Remove Starlight on Minecraft 1.20+ to simplify your mod list.',
    verificationStatus: 'provider-declared',
    lastVerified: '2026-01-05',
  },
  {
    id: 'distanthorizons-lowram',
    projects: ['distanthorizons'],
    affectedVersions: ['*'],
    minecraftVersions: ['*'],
    loaders: ['fabric', 'forge', 'neoforge'],
    conflictType: 'memory-warning',
    title: 'Distant Horizons requires higher memory and CPU',
    description:
      'LOD terrain generation and storage substantially increase RAM usage, disk usage, and CPU load on low-memory devices.',
    evidenceSource: 'Distant Horizons wiki & hardware notes',
    suggestedResolution:
      'Disable or mark as client-only optional for Android Java launchers or systems allocating under 4 GB RAM.',
    verificationStatus: 'community-reported',
    lastVerified: '2026-01-20',
  },
  {
    id: 'iris-lowram-shaders',
    projects: ['iris', 'oculus'],
    affectedVersions: ['*'],
    minecraftVersions: ['*'],
    loaders: ['fabric', 'forge', 'neoforge', 'quilt'],
    conflictType: 'memory-warning',
    title: 'Shader pipelines impact mobile and integrated GPUs',
    description:
      'Iris/Oculus themselves are lightweight, but enabling heavy shader packs can severely reduce frame rates on integrated GPUs or Android launchers.',
    evidenceSource: 'Community hardware guidance',
    suggestedResolution:
      'Keep shader mods optional on low-end profiles and ship disabled shader settings by default.',
    verificationStatus: 'community-reported',
    lastVerified: '2026-02-10',
  },
  {
    id: 'ferritecore-memory-saver',
    projects: ['ferrite-core', 'memoryleakfix'],
    affectedVersions: ['*'],
    minecraftVersions: ['1.21', '1.21.1', '1.21.4'],
    loaders: ['fabric', 'neoforge'],
    conflictType: 'redundant',
    title: 'MemoryLeakFix may be unnecessary on newer releases',
    description:
      'Many historical memory leaks targeted by MemoryLeakFix were patched in newer Minecraft releases; verify version support before adding.',
    evidenceSource: 'MemoryLeakFix Modrinth compatibility listing',
    suggestedResolution: 'Prefer FerriteCore for baseline memory reduction on modern versions.',
    verificationStatus: 'unverified',
    lastVerified: '2025-12-12',
  },
];

export const COMPATIBILITY_RULES: CompatibilityRule[] = RAW_COMPATIBILITY_RULES.map((rule) =>
  CompatibilityRuleSchema.parse(rule)
);

export function evaluateCompatibilityRules(
  slugsOrIds: string[],
  minecraftVersion: string,
  loader: ModLoader
): CompatibilityRule[] {
  const normalized = new Set(slugsOrIds.map((s) => s.toLowerCase()));
  return COMPATIBILITY_RULES.filter((rule) => {
    const loaderMatch = rule.loaders.includes(loader);
    if (!loaderMatch) return false;
    const mcMatch =
      rule.minecraftVersions.includes('*') ||
      rule.minecraftVersions.some(
        (v) => minecraftVersion === v || minecraftVersion.startsWith(v + '.')
      );
    if (!mcMatch) return false;
    return rule.projects.every((p) => normalized.has(p.toLowerCase()));
  });
}

export function getCompatibilityDbSchemaDoc() {
  return {
    schemaVersion: '1.0.0',
    statuses: ['provider-declared', 'runtime-confirmed', 'community-reported', 'unverified'],
    conflictTypes: [
      'incompatible',
      'redundant',
      'crash-risk',
      'loader-mismatch',
      'memory-warning',
      'client-only-on-server',
    ],
    totalRules: COMPATIBILITY_RULES.length,
  };
}
