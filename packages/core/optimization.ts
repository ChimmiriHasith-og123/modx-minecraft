import type { HardwareProfile, ModLoader, PackModEntry } from './schemas.ts';

export const HARDWARE_PRESETS: HardwareProfile[] = [
  {
    id: 'low-end-pc',
    name: 'Low-end PC',
    deviceType: 'low-end-pc',
    systemRamMB: 4096,
    allocatedRamMB: 2048,
    priority: 'max-performance',
  },
  {
    id: 'mid-range-pc',
    name: 'Mid-range PC',
    deviceType: 'mid-range-pc',
    systemRamMB: 8192,
    allocatedRamMB: 4096,
    priority: 'balanced',
  },
  {
    id: 'high-end-pc',
    name: 'High-end Gaming PC',
    deviceType: 'high-end-pc',
    systemRamMB: 16384,
    allocatedRamMB: 6144,
    priority: 'max-visuals',
  },
  {
    id: 'gaming-laptop',
    name: 'Gaming Laptop',
    deviceType: 'gaming-laptop',
    systemRamMB: 16384,
    allocatedRamMB: 4096,
    priority: 'balanced',
  },
  {
    id: 'android-launcher',
    name: 'Android Java Launcher',
    deviceType: 'android-launcher',
    systemRamMB: 4096,
    allocatedRamMB: 1792,
    priority: 'mobile-friendly',
  },
  {
    id: 'dedicated-server',
    name: 'Dedicated Server',
    deviceType: 'dedicated-server',
    systemRamMB: 8192,
    allocatedRamMB: 6144,
    priority: 'server-focused',
  },
];

export interface OptimizationRecommendation {
  query: string;
  slugHint: string;
  category: 'rendering' | 'memory' | 'logic' | 'entities' | 'chunks' | 'startup';
  reason: string;
  loaders: ModLoader[];
}

export interface VideoSettingsRecommendation {
  renderDistance: string;
  simulationDistance: string;
  graphics: string;
  particles: string;
  clouds: string;
  shaders: string;
  entityDistance: string;
  javaVersion: string;
  jvmFlagsNote: string;
}

export function getOptimizationQueriesForLoader(
  loader: ModLoader,
  priority: HardwareProfile['priority']
): OptimizationRecommendation[] {
  const base: OptimizationRecommendation[] = [
    {
      query: loader === 'forge' ? 'embeddium' : 'sodium',
      slugHint: loader === 'forge' ? 'embeddium' : 'sodium',
      category: 'rendering',
      reason: 'Substantially improves chunk rendering efficiency and reduces frame-time spikes.',
      loaders: [loader],
    },
    {
      query: 'ferritecore',
      slugHint: 'ferrite-core',
      category: 'memory',
      reason: 'Reduces RAM consumed by block states and model data across modded instances.',
      loaders: [loader],
    },
    {
      query: loader === 'forge' ? 'canary' : 'lithium',
      slugHint: loader === 'forge' ? 'canary' : 'lithium',
      category: 'logic',
      reason: 'Optimizes game physics, mob AI, and server tick processing without altering vanilla behavior.',
      loaders: [loader],
    },
    {
      query: 'entityculling',
      slugHint: 'entityculling',
      category: 'entities',
      reason: 'Skips rendering hidden entities and block entities behind solid walls.',
      loaders: [loader],
    },
    {
      query: 'immediatelyfast',
      slugHint: 'immediatelyfast',
      category: 'rendering',
      reason: 'Improves immediate-mode rendering performance for GUIs, text, and entities.',
      loaders: [loader],
    },
    {
      query: 'modernfix',
      slugHint: 'modernfix',
      category: 'startup',
      reason: 'Reduces launch times and lowers baseline memory footprint on modded packs.',
      loaders: [loader],
    },
  ];

  if (priority === 'server-focused') {
    return base.filter((b) => b.category === 'memory' || b.category === 'logic' || b.category === 'startup');
  }
  return base;
}

export function recommendSettings(profile: HardwareProfile, mcVersion: string): VideoSettingsRecommendation {
  const majorMinor = mcVersion.split('.').slice(0, 2).join('.');
  const isModernJava21 = majorMinor === '1.21' || (mcVersion.startsWith('1.20.5') || mcVersion.startsWith('1.20.6'));
  const javaVersion = isModernJava21 ? 'Java 21 (recommended for MC 1.20.5+)' : 'Java 17 (recommended for MC 1.18–1.20.4)';

  if (profile.deviceType === 'android-launcher' || profile.allocatedRamMB <= 2048 || profile.priority === 'mobile-friendly') {
    return {
      renderDistance: '6–8 chunks (estimate)',
      simulationDistance: '5–6 chunks',
      graphics: 'Fast',
      particles: 'Decreased or Minimal',
      clouds: 'Off or Fast',
      shaders: 'Off (avoid heavy shaders on mobile GPUs)',
      entityDistance: '75%',
      javaVersion,
      jvmFlagsNote:
        'Keep -Xmx within ~50% of device RAM to prevent Android OS low-memory kills. Prefer G1GC defaults with compact heap.',
    };
  }

  if (profile.priority === 'low-memory' || profile.priority === 'max-performance' || profile.allocatedRamMB <= 3072) {
    return {
      renderDistance: '8–10 chunks (estimate)',
      simulationDistance: '6 chunks',
      graphics: 'Fast',
      particles: 'Decreased',
      clouds: 'Fast',
      shaders: 'Off',
      entityDistance: '75–100%',
      javaVersion,
      jvmFlagsNote:
        'Allocate 2.5–3 GB (-Xmx3G) for light packs; avoid over-allocating on 4–8 GB systems so the OS remains responsive.',
    };
  }

  if (profile.priority === 'server-focused' || profile.deviceType === 'dedicated-server') {
    return {
      renderDistance: '8–10 chunks (server view-distance)',
      simulationDistance: '6–8 chunks',
      graphics: 'N/A (headless server)',
      particles: 'N/A',
      clouds: 'N/A',
      shaders: 'N/A',
      entityDistance: 'Default',
      javaVersion,
      jvmFlagsNote:
        'Use Aikar-style G1GC flags with matching -Xms and -Xmx, leaving 1.5–2 GB headroom for the OS and native buffers.',
    };
  }

  if (profile.priority === 'max-visuals' && profile.allocatedRamMB >= 6144) {
    return {
      renderDistance: '14–20 chunks (estimate)',
      simulationDistance: '10 chunks',
      graphics: 'Fancy',
      particles: 'All',
      clouds: 'Fancy',
      shaders: 'Supported (Iris/Oculus optional)',
      entityDistance: '100–125%',
      javaVersion,
      jvmFlagsNote:
        'Allocate 6–8 GB (-Xmx6G or -Xmx8G). Assigning more than 10–12 GB can trigger longer GC pauses unless tuned.',
    };
  }

  return {
    renderDistance: '10–12 chunks (estimate)',
    simulationDistance: '8 chunks',
    graphics: 'Fancy',
    particles: 'All',
    clouds: 'Fast',
    shaders: 'Lightweight shaders only',
    entityDistance: '100%',
    javaVersion,
    jvmFlagsNote:
      'Allocate 4–6 GB depending on mod count while preserving at least 3–4 GB for your operating system.',
  };
}

export function analyzePackResourceNotes(mods: PackModEntry[], profile: HardwareProfile): string[] {
  const notes: string[] = [];
  const enabled = mods.filter((m) => m.enabled);
  const categories = enabled.flatMap((m) => m.categories.map((c) => c.toLowerCase()));
  const count = enabled.length;

  const worldgenCount = categories.filter((c) => c === 'worldgen' || c === 'dimensions').length;
  const mobsCount = categories.filter((c) => c === 'mobs' || c === 'adventure').length;
  const techCount = categories.filter((c) => c === 'technology' || c === 'storage').length;
  const hasOptimization = enabled.some((m) =>
    ['sodium', 'embeddium', 'lithium', 'canary', 'ferrite-core', 'modernfix'].includes(m.slug.toLowerCase())
  );

  if (profile.allocatedRamMB <= 2048 && count > 35) {
    notes.push(
      `This pack has ${count} enabled projects, which may exceed comfortable startup headroom on ${profile.allocatedRamMB} MB allocated RAM (estimate). Consider pruning heavy content mods.`
    );
  }
  if (worldgenCount >= 4) {
    notes.push(
      `Multiple world-generation or dimension mods detected (${worldgenCount} category hits). Expect longer initial chunk generation and higher disk usage.`
    );
  }
  if (mobsCount >= 6) {
    notes.push(
      `Content-rich creature/adventure lineup (${mobsCount} category hits). Entity culling and Lithium/Canary are recommended to keep tick times stable.`
    );
  }
  if (techCount >= 5) {
    notes.push(
      `Automation/technology mods detected. Late-game bases with chunk loaders increase server tick and memory usage.`
    );
  }
  if (!hasOptimization && count >= 5) {
    notes.push(
      'No core optimization mod (Sodium/Embeddium, FerriteCore, Lithium/ModernFix) is currently installed. Use MODX Boost to add compatible optimizations.'
    );
  }
  if (profile.allocatedRamMB >= profile.systemRamMB && profile.systemRamMB > 0) {
    notes.push(
      `Allocated Minecraft RAM (${profile.allocatedRamMB} MB) should stay below total system RAM (${profile.systemRamMB} MB) so your OS does not swap or terminate the game.`
    );
  }
  if (notes.length === 0) {
    notes.push(
      `Pack footprint (${count} enabled projects) looks balanced for ${profile.name} (${profile.allocatedRamMB} MB allocated). Estimates are metadata-based, not live FPS benchmarks.`
    );
  }
  return notes;
}
