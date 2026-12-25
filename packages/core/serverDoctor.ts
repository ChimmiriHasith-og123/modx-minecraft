export interface ServerPerformanceSample {
  source: 'manual' | 'spark-json' | 'server-log';
  recordedAt: string;
  tps?: number;
  tps1m?: number;
  tps5m?: number;
  tps15m?: number;
  msptMin?: number;
  msptMedian?: number;
  msptP95?: number;
  msptMax?: number;
  pingMs?: number;
  clientFps?: number;
  ramUsedMB?: number;
  ramAllocatedMB?: number;
  cpuPercent?: number;
  playerCount?: number;
  entityCount?: number;
  chunkCount?: number;
  gcPauseMs?: number;
  notes?: string;
}

export interface ServerLagDiagnosisItem {
  id: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  confidence: 'measured' | 'suspected';
  evidence: string;
  likelyCause: string;
  investigationSteps: string[];
  safeChanges: Array<{ action: string; tradeoff: string }>;
  docRef: { label: string; url: string };
}

export interface PerformanceKnowledgeEntry {
  id: string;
  metric: string;
  beginnerSummary: string;
  advancedDetail: string;
  healthyTarget: string;
  docUrl: string;
}

export const PERFORMANCE_KNOWLEDGE_BASE: PerformanceKnowledgeEntry[] = [
  {
    id: 'tps',
    metric: 'TPS (Ticks Per Second)',
    beginnerSummary: 'Minecraft runs its world simulation 20 times every second. Sustained dips below 20 TPS make mobs move slowly, blocks snap back, or eating lag.',
    advancedDetail: 'Because Minecraft keeps most simulation logic on a single main server thread, TPS can drop even if overall multi-core CPU usage looks low. Some server forks mask brief slowdowns, so always inspect MSPT alongside TPS.',
    healthyTarget: '20.0 TPS sustained',
    docUrl: 'https://spark.lucko.me/docs/guides/Finding-the-cause-of-lag-spikes',
  },
  {
    id: 'mspt',
    metric: 'MSPT (Milliseconds Per Tick)',
    beginnerSummary: 'How long one simulation step takes to finish. Every tick has a 50 ms budget (1,000 ms ÷ 20 ticks).',
    advancedDetail: 'Track min, median, p95, and max MSPT. Median shows steady workload; p95/max reveals lag spikes from garbage collection, world saves, or chunk generation even when average TPS still reports 20.',
    healthyTarget: '≤ 40–50 ms (watch p95 spikes)',
    docUrl: 'https://spark.lucko.me/docs/guides/Tick-Loop',
  },
  {
    id: 'ping',
    metric: 'Ping (Network Latency)',
    beginnerSummary: 'The round-trip travel time between your device and the server. High ping causes delayed hits and chat while the world itself still runs smoothly for others.',
    advancedDetail: 'Measured in milliseconds. High ping with normal server TPS (~20) and low MSPT (<50 ms) points to routing, Wi-Fi packet loss, or geographic distance rather than server CPU overload.',
    healthyTarget: '< 80–120 ms for comfortable play',
    docUrl: 'https://minecraft.wiki/w/Tutorial/Troubleshooting_connection_issues',
  },
  {
    id: 'fps',
    metric: 'FPS (Frames Per Second)',
    beginnerSummary: 'Client-side rendering speed on YOUR computer or phone. Low FPS means choppy visuals, NOT a slow server.',
    advancedDetail: 'Check whether FPS drops when TPS is still 20. Shaders, render distance, particle count, GPU drivers, and client rendering mods (Sodium/Embeddium) affect FPS independently from dedicated server TPS.',
    healthyTarget: 'Matches display comfort (30–60+ FPS)',
    docUrl: 'https://modrinth.com/mod/sodium',
  },
  {
    id: 'memory',
    metric: 'Memory & Garbage Collection',
    beginnerSummary: 'RAM holds active chunks, mods, and objects. Both too little RAM and excessive RAM can cause stuttering pauses.',
    advancedDetail: 'Distinguish allocated heap (-Xmx), actively used heap, OS free memory, and GC pause duration. Over-allocating huge heaps (e.g., 16 GB+ for a small pack) can create longer stop-the-world GC pauses if tuning is unsuitable.',
    healthyTarget: 'Steady sawtooth usage; short GC pauses',
    docUrl: 'https://spark.lucko.me/docs/guides/The-tick-loop',
  },
  {
    id: 'cpu',
    metric: 'CPU Single-Thread Bottlenecks',
    beginnerSummary: 'A fast single CPU core matters more than having 16 slower cores for modded Minecraft ticks.',
    advancedDetail: 'Total CPU utilization reading 25% on a 4-core VPS can still mean one main server thread is 100% saturated and falling behind 50 ms per tick.',
    healthyTarget: 'Main thread below 80% tick budget',
    docUrl: 'https://spark.lucko.me/docs/',
  },
  {
    id: 'storage',
    metric: 'Storage I/O & World Saving',
    beginnerSummary: 'Slow disks cause periodic freezes whenever the server saves chunks or generates new terrain.',
    advancedDetail: 'Shared free hosts and HDDs can stall autosave operations. SSD/NVMe storage helps chunk reads/writes, while pre-generating chunks avoids runtime disk + CPU spikes during exploration.',
    healthyTarget: 'NVMe/SSD with disk headroom',
    docUrl: 'https://spark.lucko.me/docs/guides/Finding-the-cause-of-lag-spikes',
  },
];

/**
 * Safely parses real measurements from a Spark JSON export (?raw=1) or server log excerpt.
 * NEVER fabricates missing values.
 */
export function parseSparkJsonReport(rawJson: string): {
  sample: ServerPerformanceSample | null;
  topNotes: string[];
  error?: string;
} {
  try {
    const data = JSON.parse(rawJson) as Record<string, unknown>;
    const stats = (data.metadata as Record<string, unknown> | undefined)?.platformStatistics as Record<string, unknown> | undefined;
    const tpsObj = stats?.tps as Record<string, number> | undefined;
    const msptObj = stats?.mspt as Record<string, Record<string, number> | number> | undefined;
    const memObj = stats?.memory as Record<string, Record<string, number>> | undefined;
    const cpuObj = stats?.cpu as Record<string, Record<string, number>> | undefined;
    const last1m = msptObj?.last1m as Record<string, number> | undefined;
    const gcRaw = stats?.gc as Record<string, { total?: number; avgTime?: number }> | undefined;

    const sample: ServerPerformanceSample = {
      source: 'spark-json',
      recordedAt: new Date().toISOString(),
    };

    if (typeof tpsObj?.last1m === 'number') {
      sample.tps = Number(tpsObj.last1m.toFixed(2));
      sample.tps1m = sample.tps;
    }
    if (typeof tpsObj?.last5m === 'number') sample.tps5m = Number(tpsObj.last5m.toFixed(2));
    if (typeof tpsObj?.last15m === 'number') sample.tps15m = Number(tpsObj.last15m.toFixed(2));
    if (typeof last1m?.min === 'number') sample.msptMin = Number(last1m.min.toFixed(1));
    if (typeof last1m?.median === 'number') sample.msptMedian = Number(last1m.median.toFixed(1));
    if (typeof last1m?.percentile95th === 'number') sample.msptP95 = Number(last1m.percentile95th.toFixed(1));
    if (typeof last1m?.max === 'number') sample.msptMax = Number(last1m.max.toFixed(1));
    if (typeof memObj?.heap?.used === 'number') sample.ramUsedMB = Math.round(memObj.heap.used / (1024 * 1024));
    if (typeof memObj?.heap?.max === 'number') sample.ramAllocatedMB = Math.round(memObj.heap.max / (1024 * 1024));
    if (typeof cpuObj?.processUsage?.last1m === 'number') sample.cpuPercent = Math.round(cpuObj.processUsage.last1m * 100);
    if (typeof stats?.playerCount === 'number') sample.playerCount = stats.playerCount;
    if (typeof stats?.entityCount === 'number') sample.entityCount = stats.entityCount;

    const topNotes: string[] = [];
    if (gcRaw && typeof gcRaw === 'object') {
      const gcValues = Object.values(gcRaw);
      const maxAvg = gcValues.reduce((acc, g) => Math.max(acc, Number(g?.avgTime ?? 0)), 0);
      if (maxAvg > 0) {
        sample.gcPauseMs = Math.round(maxAvg);
        topNotes.push(`GC average pause reported: ${sample.gcPauseMs} ms.`);
      }
    }
    topNotes.push('A mod name appearing inside a Spark profile indicates execution context — not automatic blame.');

    const hasAnyMetric =
      sample.tps !== undefined ||
      sample.msptMedian !== undefined ||
      sample.msptP95 !== undefined ||
      sample.ramUsedMB !== undefined ||
      sample.cpuPercent !== undefined;

    if (!hasAnyMetric) {
      return {
        sample: null,
        topNotes,
        error: 'JSON parsed, but no Spark platformStatistics metrics (TPS/MSPT/heap/CPU) were found. Export raw metadata using ?raw=1 on spark.lucko.me.',
      };
    }

    return { sample, topNotes };
  } catch {
    return {
      sample: null,
      topNotes: [],
      error: 'Could not parse JSON. Paste valid Spark ?raw=1 JSON metadata or enter measurements manually.',
    };
  }
}

export function diagnoseServerPerformance(
  sample: ServerPerformanceSample,
  rawLogExcerpt = ''
): ServerLagDiagnosisItem[] {
  const items: ServerLagDiagnosisItem[] = [];
  const tps = sample.tps ?? sample.tps1m;
  const mspt = sample.msptP95 ?? sample.msptMedian;

  // 1. Normal TPS + low client FPS
  if ((tps === undefined || tps >= 19) && sample.clientFps !== undefined && sample.clientFps < 35) {
    items.push({
      id: 'client-fps-bottleneck',
      title: 'Client rendering bottleneck (not server lag)',
      severity: 'warning',
      confidence: 'measured',
      evidence: `Client FPS ${sample.clientFps}${tps !== undefined ? ` while server TPS is ${tps}` : ''}.`,
      likelyCause: 'Low frame rate on the player device (shaders, render distance, GPU limits, or missing rendering optimizations).',
      investigationSteps: [
        'Compare FPS with shaders disabled vs enabled.',
        'Lower client render distance and particle density first.',
      ],
      safeChanges: [
        { action: 'Lower client render distance by 2–4 chunks', tradeoff: 'Shorter visual horizon only; server gameplay unchanged.' },
        { action: 'Use compatible Sodium/Embeddium client optimization', tradeoff: 'Client-only; does not affect server ticks.' },
      ],
      docRef: { label: 'MODX Boost / Client Performance', url: 'https://modrinth.com/mod/sodium' },
    });
  }

  // 2. Low TPS / High MSPT
  if ((tps !== undefined && tps < 18) || (mspt !== undefined && mspt > 50)) {
    items.push({
      id: 'server-tick-overload',
      title: 'Server tick processing overload',
      severity: (tps !== undefined && tps < 14) || (mspt !== undefined && mspt > 70) ? 'critical' : 'warning',
      confidence: 'measured',
      evidence: `${tps !== undefined ? `TPS ${tps}` : ''}${tps !== undefined && mspt !== undefined ? ' · ' : ''}${mspt !== undefined ? `MSPT ${mspt} ms (budget 50 ms)` : ''}`,
      likelyCause: 'Main server thread is spending longer than 50 ms per tick simulating entities, chunks, redstone, or mod mechanics.',
      investigationSteps: [
        'Run a Spark profiler capture during actual lag (not while idle).',
        'Check whether spikes correlate with player exploration or loaded mob farms.',
        'Note: adding more RAM alone rarely fixes CPU-bound tick lag.',
      ],
      safeChanges: [
        { action: 'Lower simulation-distance from 10 to 6–8 in server.properties', tradeoff: 'Distant farms/mobs pause slightly closer to players.' },
        { action: 'Check Lithium/Canary availability for your loader & version', tradeoff: 'Minimal gameplay change; verify compatibility first.' },
      ],
      docRef: { label: 'Official Spark Tick Loop Guide', url: 'https://spark.lucko.me/docs/guides/Tick-Loop' },
    });
  }

  // 3. High ping with healthy TPS
  if (sample.pingMs !== undefined && sample.pingMs > 150 && (tps === undefined || tps >= 18.5)) {
    items.push({
      id: 'network-latency',
      title: 'High network latency (connection path)',
      severity: sample.pingMs > 280 ? 'warning' : 'info',
      confidence: 'measured',
      evidence: `Ping ${sample.pingMs} ms${tps !== undefined ? ` with healthy TPS ${tps}` : ''}.`,
      likelyCause: 'Network routing, Wi-Fi instability, ISP peering, or server geographic distance.',
      investigationSteps: [
        'Check whether all players experience high ping or only one player.',
        'Test wired Ethernet vs Wi-Fi if possible.',
      ],
      safeChanges: [
        { action: 'Choose a server region closer to most players', tradeoff: 'Requires migration/backup before moving hosts.' },
      ],
      docRef: { label: 'Minecraft Connection Troubleshooting', url: 'https://minecraft.wiki/w/Tutorial/Troubleshooting_connection_issues' },
    });
  }

  // 4. GC pauses / Memory pressure
  const heapRatio =
    sample.ramUsedMB !== undefined && sample.ramAllocatedMB && sample.ramAllocatedMB > 0
      ? sample.ramUsedMB / sample.ramAllocatedMB
      : null;
  if ((sample.gcPauseMs !== undefined && sample.gcPauseMs >= 150) || (heapRatio !== null && heapRatio >= 0.88)) {
    items.push({
      id: 'gc-memory-pressure',
      title: 'Memory pressure or garbage collection pauses',
      severity: (sample.gcPauseMs ?? 0) >= 400 || (heapRatio ?? 0) >= 0.94 ? 'critical' : 'warning',
      confidence: 'measured',
      evidence: [
        heapRatio !== null ? `Heap ${sample.ramUsedMB}/${sample.ramAllocatedMB} MB (${Math.round(heapRatio * 100)}%)` : '',
        sample.gcPauseMs !== undefined ? `Avg GC pause ${sample.gcPauseMs} ms` : '',
      ].filter(Boolean).join(' · '),
      likelyCause: 'JVM heap is close to full or spending noticeable time pausing threads to reclaim memory.',
      investigationSteps: [
        'Inspect whether heap usage steadily climbs without returning down (possible leak).',
        'Verify your host allows custom JVM flags and you have OS headroom.',
      ],
      safeChanges: [
        { action: 'Install FerriteCore if compatible with your MC version/loader', tradeoff: 'Very low gameplay risk; reduces blockstate memory footprint.' },
        { action: 'Reduce view-distance or excessive chunk loaders', tradeoff: 'Slightly fewer simultaneously loaded chunks.' },
      ],
      docRef: { label: 'Spark Profiler Memory Guide', url: 'https://spark.lucko.me/docs/guides/Memory-and-GC' },
    });
  }

  // 5. Server log clues ("Can't keep up", chunk/save stalls, entity spam)
  if (/Can't keep up!|running \d+ms behind/i.test(rawLogExcerpt)) {
    items.push({
      id: 'log-cant-keep-up',
      title: 'Server log reports "Can\'t keep up!" tick stalls',
      severity: 'warning',
      confidence: 'measured',
      evidence: 'Detected "Can\'t keep up!" warning line in server log.',
      likelyCause: 'Temporary or sustained tick behind schedule (chunk generation, autosave, GC, or single-thread CPU saturation).',
      investigationSteps: [
        'Check timestamps: do stalls happen every 5 minutes (autosave) or during new chunk exploration?',
        'Capture a Spark profile during the slowdown.',
      ],
      safeChanges: [
        { action: 'Pre-generate chunks inside a reasonable border before big events', tradeoff: 'Uses disk space — check hosting storage cap first.' },
      ],
      docRef: { label: 'Spark Cause-of-Lag Guide', url: 'https://spark.lucko.me/docs/guides/Finding-the-cause-of-lag-spikes' },
    });
  }

  if (sample.entityCount !== undefined && sample.entityCount > 900) {
    items.push({
      id: 'high-entity-count',
      title: 'Elevated loaded entity count',
      severity: 'warning',
      confidence: 'suspected',
      evidence: `${sample.entityCount} loaded entities reported.`,
      likelyCause: 'Large mob farms, dropped items, villagers, or entity-heavy mods increasing AI and collision cost.',
      investigationSteps: [
        'Use Spark or `/debug` entity breakdowns to locate dense chunks.',
      ],
      safeChanges: [
        { action: 'Trim unneeded item entities or spread out large animal/villager farms', tradeoff: 'Changes farm density only.' },
      ],
      docRef: { label: 'Spark Entity Profiling', url: 'https://spark.lucko.me/docs/' },
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'no-confirmed-bottleneck',
      title: 'No critical bottleneck detected from supplied data',
      severity: 'info',
      confidence: 'suspected',
      evidence: 'Supplied metrics are within healthy ranges or insufficient to pinpoint a cause.',
      likelyCause: 'Need a capture taken during an active lag spike (Spark ?raw=1 JSON or server log excerpt).',
      investigationSteps: [
        'Capture metrics while actively reproducing the slowdown.',
        'Record player count, action (exploring vs base), and duration for before/after comparisons.',
      ],
      safeChanges: [],
      docRef: { label: 'Spark Documentation', url: 'https://spark.lucko.me/docs/' },
    });
  }

  return items;
}
