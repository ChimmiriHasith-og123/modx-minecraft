import type { HostingProviderId, ManualServerProfile, Modpack, PackModEntry } from './schemas.ts';

export type CapabilityLevel = 'verified' | 'partial' | 'unsupported' | 'unknown';

export interface HostingProviderInfo {
  id: HostingProviderId;
  name: string;
  website: string;
  docsUrl: string;
  pricingModel: 'free' | 'paid-payg' | 'free-and-paid' | 'self-hosted' | 'varies';
  publishedFreeRamMB: number | null;
  maxRamMB: number | null;
  cpuSummary: string;
  publishedStorageGB: number | null;
  maxModpackUploadMB: number | null;
  modloaderSupport: string[];
  customModpackUpload: CapabilityLevel;
  directFileUpload: CapabilityLevel;
  worldUpload: CapabilityLevel;
  datapackSupport: CapabilityLevel;
  officialApi: CapabilityLevel;
  sftpAccess: CapabilityLevel;
  apiDocsUrl?: string;
  sleepBehavior: string;
  exportStrategy: 'mrpack-import' | 'catalog-checklist' | 'server-package' | 'custom-upload';
  installationSummary: string[];
  warnings: string[];
  lastVerified: string;
  notes: string;
}

/**
 * Verified hosting provider capability registry grounded in official published docs
 * retrieved on 2026-12-24. Unknown/variable specs remain explicitly null/unknown.
 */
export const HOSTING_PROVIDERS: HostingProviderInfo[] = [
  {
    id: 'falix',
    name: 'FalixNodes',
    website: 'https://falixnodes.net',
    docsUrl: 'https://falixnodes.net/guides/',
    pricingModel: 'free-and-paid',
    publishedFreeRamMB: 3072,
    maxRamMB: null,
    cpuSummary: '1 shared CPU core on free tier (paid plans vary)',
    publishedStorageGB: 10,
    maxModpackUploadMB: 100,
    modloaderSupport: ['fabric', 'forge', 'neoforge', 'quilt'],
    customModpackUpload: 'verified',
    directFileUpload: 'verified',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'unknown',
    sftpAccess: 'partial',
    sleepBehavior: 'Free servers sleep when empty and wake on join attempt.',
    exportStrategy: 'mrpack-import',
    installationSummary: [
      'Open your FalixNodes panel → select your Minecraft Java server.',
      'Open Modpacks → switch to the "My packs" tab → click "Create new pack".',
      'Choose Import and upload the exported server .mrpack (must be ≤ 100 MB).',
      'Check the imported mod list: unrecognized or restricted mods may be skipped.',
      'Verify Minecraft version, modloader, and available RAM before starting.',
    ],
    warnings: [
      'Custom pack import files are limited to 100 MB on documented panel imports.',
      'Falix official guides note many modpacks need 6 GB+ RAM; the 3 GB free tier suits lightweight packs.',
      'Mods not recognized on Modrinth/CurseForge may be omitted during panel parsing.',
    ],
    lastVerified: '2026-12-24',
    notes: 'Free tier: published 3 GB shared RAM, 1 CPU core, 10 GB NVMe storage.',
  },
  {
    id: 'aternos',
    name: 'Aternos',
    website: 'https://aternos.org',
    docsUrl: 'https://support.aternos.org',
    pricingModel: 'free',
    publishedFreeRamMB: 2048,
    maxRamMB: null,
    cpuSummary: 'Dynamic shared allocation (not manually configurable)',
    publishedStorageGB: 4,
    maxModpackUploadMB: null,
    modloaderSupport: ['fabric', 'forge', 'neoforge'],
    customModpackUpload: 'unsupported',
    directFileUpload: 'unsupported',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'unsupported',
    sftpAccess: 'unsupported',
    sleepBehavior: 'Servers shut down when empty after countdown; manual start required.',
    exportStrategy: 'catalog-checklist',
    installationSummary: [
      'Open Software on Aternos and install your exact Minecraft version + modloader.',
      'Open the Mods page and install each mod individually using the MODX checklist.',
      'Match exact version numbers where available; do NOT attempt custom .zip modpack uploads.',
      'Attach worlds (≤ 4 GB total server storage) and data packs via Worlds → Files.',
      'Keep total mods lightweight to fit dynamic memory and the 4 GB disk cap.',
    ],
    warnings: [
      'Aternos does NOT support uploading custom .mrpack or .zip modpacks directly.',
      'Hard 4 GB total server storage limit across worlds, mods, and configs combined.',
      'Memory is dynamically assigned (~2 GB base, higher on some modded versions) and cannot be set manually.',
    ],
    lastVerified: '2026-12-24',
    notes: 'Free catalog-only hosting. Temporary 500 MB boosts available via official partners (e.g. Medal.tv).',
  },
  {
    id: 'exaroton',
    name: 'exaroton',
    website: 'https://exaroton.com',
    docsUrl: 'https://support.exaroton.com',
    apiDocsUrl: 'https://developers.exaroton.com',
    pricingModel: 'paid-payg',
    publishedFreeRamMB: null,
    maxRamMB: 16384,
    cpuSummary: 'Scaled shared CPU core proportional to RAM (Ryzen/DDR5 nodes)',
    publishedStorageGB: 10,
    maxModpackUploadMB: null,
    modloaderSupport: ['fabric', 'forge', 'neoforge', 'quilt'],
    customModpackUpload: 'verified',
    directFileUpload: 'verified',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'verified',
    sftpAccess: 'verified',
    sleepBehavior: 'Pay-as-you-go (1 credit = €0.01 per GB/hour online). Auto-stop supported.',
    exportStrategy: 'custom-upload',
    installationSummary: [
      'Configure RAM (2–16 GB) under Options based on the MODX server estimate.',
      'Select Custom Software or a matching modloader version on the Software page.',
      'Upload server mods/overrides using the File Manager or authorized SFTP.',
      'For modern Forge/NeoForge, point startup args to the generated unix_args.txt.',
      'Optional: manage start/stop and monitoring using the official exaroton API token.',
    ],
    warnings: [
      'Hard 10 GB total storage limit (avoid heavy server-side pre-generation or massive LOD caches).',
      '10 credits per 30 days storage fee applies if runtime usage is below 10 credits.',
    ],
    lastVerified: '2026-12-24',
    notes: 'Sister platform to Aternos with official REST/WebSocket API (Bearer token) and custom uploads.',
  },
  {
    id: 'minehut',
    name: 'Minehut',
    website: 'https://www.minehut.com',
    docsUrl: 'https://support.minehut.com',
    pricingModel: 'free-and-paid',
    publishedFreeRamMB: 1024,
    maxRamMB: null,
    cpuSummary: 'Shared CPU allocation (scales with paid plan tier)',
    publishedStorageGB: 10,
    maxModpackUploadMB: null,
    modloaderSupport: ['fabric', 'forge', 'neoforge'],
    customModpackUpload: 'partial',
    directFileUpload: 'verified',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'unknown',
    sftpAccess: 'partial',
    sleepBehavior: 'Free tier hibernates after 5 minutes empty and wakes on join.',
    exportStrategy: 'server-package',
    installationSummary: [
      'Verify plan RAM: the 1 GB free tier is best suited for vanilla/Paper plugins or very tiny mod lists.',
      'Select your supported Minecraft version and loader inside the Minehut panel.',
      'Upload allowed files through the File Manager (SFTP requires 2 GB+ paid plan).',
      'Keep concurrent players within the free 10-slot limit unless upgraded.',
    ],
    warnings: [
      'Free tier provides only 1 GB RAM — most modded Minecraft servers will run out of memory.',
      'SFTP, custom domains, and sub-users require at least a 2 GB paid plan.',
    ],
    lastVerified: '2026-12-24',
    notes: 'Free tier: 1 GB RAM, 10 max concurrent players, up to 5 servers (1 online at once).',
  },
  {
    id: 'pterodactyl',
    name: 'Pterodactyl Panel (Generic)',
    website: 'https://pterodactyl.io',
    docsUrl: 'https://pterodactyl.io/panel/1.0/getting_started.html',
    apiDocsUrl: 'https://pterodactyl.io/api/client/index.html',
    pricingModel: 'varies',
    publishedFreeRamMB: null,
    maxRamMB: null,
    cpuSummary: 'Depends on your hosting provider or self-hosted node',
    publishedStorageGB: null,
    maxModpackUploadMB: null,
    modloaderSupport: ['fabric', 'forge', 'neoforge', 'quilt'],
    customModpackUpload: 'partial',
    directFileUpload: 'verified',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'verified',
    sftpAccess: 'verified',
    sleepBehavior: 'Controlled by your panel host configuration.',
    exportStrategy: 'server-package',
    installationSummary: [
      'Enter your real allocated RAM, CPU, and disk quota in the Manual Server Profile.',
      'Upload the exported MODX server ZIP to your server root via File Manager or SFTP.',
      'Extract mods/, config/, and world/datapacks/ without overwriting existing worlds.',
      'Configure the panel Egg/Startup command for your exact Minecraft version and loader.',
    ],
    warnings: [
      'Resource limits and archive upload caps vary by host — enter actual values from your panel.',
      'Never paste panel passwords into third-party websites; use scoped Client API keys only if needed.',
    ],
    lastVerified: '2026-12-24',
    notes: 'Supports documented Client API and SFTP when enabled by the panel operator.',
  },
  {
    id: 'self-hosted',
    name: 'Self-Hosted Dedicated Server',
    website: 'https://www.minecraft.net/download/server',
    docsUrl: 'https://minecraft.wiki/w/Tutorials/Setting_up_a_server',
    pricingModel: 'self-hosted',
    publishedFreeRamMB: null,
    maxRamMB: null,
    cpuSummary: 'Uses your own hardware (single-thread CPU speed matters most)',
    publishedStorageGB: null,
    maxModpackUploadMB: null,
    modloaderSupport: ['fabric', 'forge', 'neoforge', 'quilt'],
    customModpackUpload: 'verified',
    directFileUpload: 'verified',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'unsupported',
    sftpAccess: 'verified',
    sleepBehavior: 'Runs continuously while your machine/VPS is powered on.',
    exportStrategy: 'server-package',
    installationSummary: [
      'Install the required Java runtime (Java 21+ for MC 1.20.5+, Java 17+ for 1.18–1.20.4).',
      'Download the official dedicated server installer for your exact Minecraft version & loader.',
      'Extract the MODX server setup package alongside the server files and review eula.txt.',
      'Download any restricted/manual mods listed in mod-checklist.md into the mods/ folder.',
      'Configure heap flags (-Xms / -Xmx leaving RAM free for OS) and back up world/ regularly.',
    ],
    warnings: [
      'Leave at least 2–4 GB RAM free for your operating system.',
      'Forward port 25565 (TCP) carefully or use a trusted private tunnel for friends.',
    ],
    lastVerified: '2026-12-24',
    notes: 'Full control with zero third-party hosting storage caps or upload limits.',
  },
  {
    id: 'mcserverhosting',
    name: 'MCServerHosting (Custom Panel)',
    website: 'https://www.mcserverhost.com',
    docsUrl: 'https://www.mcserverhost.com',
    pricingModel: 'varies',
    publishedFreeRamMB: null,
    maxRamMB: null,
    cpuSummary: 'Depends on your active plan (enter real specs from your panel)',
    publishedStorageGB: null,
    maxModpackUploadMB: null,
    modloaderSupport: ['fabric', 'forge', 'neoforge', 'quilt'],
    customModpackUpload: 'partial',
    directFileUpload: 'verified',
    worldUpload: 'verified',
    datapackSupport: 'verified',
    officialApi: 'unknown',
    sftpAccess: 'partial',
    sleepBehavior: 'Depends on hosting tier and panel settings.',
    exportStrategy: 'server-package',
    installationSummary: [
      'Enter your actual allocated RAM, CPU, and disk quota from your server control panel.',
      'Select matching Minecraft version and modloader on your host panel.',
      'Upload the MODX server ZIP or individual mods/config/datapacks via File Manager or SFTP.',
      'Verify restricted or local mods manually using mod-checklist.md.',
    ],
    warnings: [
      'MODX does not fabricate unpublished plan limits — confirm your actual RAM, disk, and upload caps inside your MCServerHosting control panel.',
      'Never paste panel passwords into third-party sites.',
    ],
    lastVerified: '2026-12-25',
    notes: 'Manual server profile supported; run Server Doctor locally on crash/latest logs for diagnostics.',
  },
];

export const MCSRVR_IDENTIFICATION_NOTE =
  'MCSRVR is not reliably identifiable as a standalone commercial hosting provider with published official docs; it commonly appears as a dynamic DNS suffix (e.g., .mcsrvr.online / .mcsrvr.eu). MODX omits fabricated specs for it — use "MCServerHosting (Custom Panel)", "Pterodactyl Panel (Generic)", or "Self-Hosted" with your actual allocations instead.';

export function getHostingProvider(id: HostingProviderId): HostingProviderInfo {
  return HOSTING_PROVIDERS.find((p) => p.id === id) ?? HOSTING_PROVIDERS[HOSTING_PROVIDERS.length - 1];
}

export function createDefaultServerProfile(
  providerId: HostingProviderId,
  mcVersion: string,
  loader: ManualServerProfile['loader']
): ManualServerProfile {
  const info = getHostingProvider(providerId);
  return {
    providerId,
    serverName: `My ${info.name} Server`,
    allocatedRamMB: info.publishedFreeRamMB ?? 4096,
    cpuDescription: info.cpuSummary,
    storageLimitGB: info.publishedStorageGB ?? 20,
    expectedPlayers: providerId === 'minehut' ? 4 : 6,
    minecraftVersion: mcVersion,
    loader,
    existingMods: [],
    isPublishedDefault: info.publishedFreeRamMB !== null,
  };
}

export interface HostingCompatibilityReport {
  provider: HostingProviderInfo;
  status: 'good' | 'caution' | 'limited';
  isEstimate: true;
  estimatedServerRamMB: number;
  estimatedDiskMB: number;
  sharedModCount: number;
  serverOnlyCount: number;
  clientOnlyExcludedCount: number;
  uncertainEnvMods: PackModEntry[];
  restrictedMods: PackModEntry[];
  findings: Array<{
    severity: 'info' | 'warning' | 'error';
    title: string;
    detail: string;
  }>;
  checklistRequired: boolean;
}

const HEAVY_SERVER_SLUGS = new Set([
  'create',
  'terralith',
  'alexscaves',
  'alexsmobs',
  'biomesoplenty',
  'appliedenergistics2',
  'mekanism',
  'twilightforest',
  'iceandfire',
  'betternether',
  'betterend',
  'distanthorizons',
]);

export function evaluateHostingCompatibility(
  pack: Modpack,
  profile: ManualServerProfile
): HostingCompatibilityReport {
  const provider = getHostingProvider(profile.providerId);
  const enabled = pack.mods.filter((m) => m.enabled);
  const shared: PackModEntry[] = [];
  const serverOnly: PackModEntry[] = [];
  const clientOnly: PackModEntry[] = [];
  const uncertain: PackModEntry[] = [];
  const restricted: PackModEntry[] = [];

  for (const mod of enabled) {
    if (mod.distributionRestricted || !mod.downloadUrl || mod.provider === 'local') {
      restricted.push(mod);
    }
    if (mod.projectType === 'resourcepack' || mod.projectType === 'shader') {
      clientOnly.push(mod);
      continue;
    }
    if (mod.serverSide === 'unsupported' && mod.clientSide !== 'unsupported') {
      clientOnly.push(mod);
    } else if (mod.clientSide === 'unsupported' && mod.serverSide !== 'unsupported') {
      serverOnly.push(mod);
    } else if (mod.serverSide === 'unknown' || mod.clientSide === 'unknown') {
      uncertain.push(mod);
      shared.push(mod);
    } else {
      shared.push(mod);
    }
  }

  const serverMods = [...shared, ...serverOnly];
  const heavyCount = serverMods.filter((m) => HEAVY_SERVER_SLUGS.has(m.slug.toLowerCase())).length;
  const modBytes = serverMods.reduce((acc, m) => acc + (m.fileSize || 0), 0);
  const worldBytes = (pack.worlds ?? []).reduce((acc, w) => acc + (w.fileSize || 0), 0);

  // Honest rough heuristic — always labeled as estimate, never a guarantee
  const estimatedServerRamMB = Math.round(
    1400 +
      Math.max(0, profile.expectedPlayers - 1) * 220 +
      serverMods.length * 42 +
      heavyCount * 380
  );
  const estimatedDiskMB = Math.round((modBytes + worldBytes) / (1024 * 1024)) + 650; // base MC + world growth buffer

  const findings: HostingCompatibilityReport['findings'] = [];

  if (!provider.modloaderSupport.includes(profile.loader)) {
    findings.push({
      severity: 'error',
      title: `Modloader ${profile.loader} is not listed as supported`,
      detail: `${provider.name} documents support for: ${provider.modloaderSupport.join(', ')}.`,
    });
  }

  if (provider.customModpackUpload === 'unsupported') {
    findings.push({
      severity: 'warning',
      title: 'Catalog-only hosting (no custom modpack ZIP upload)',
      detail: `${provider.name} does not support direct custom .mrpack/.zip uploads. MODX will export an exact-version checklist for manual installation.`,
    });
  }

  if (provider.maxModpackUploadMB && estimatedDiskMB > provider.maxModpackUploadMB && modBytes / (1024 * 1024) > provider.maxModpackUploadMB) {
    findings.push({
      severity: 'warning',
      title: `Archive size may exceed ${provider.maxModpackUploadMB} MB upload cap`,
      detail: `Your selected mod files total ~${Math.round(modBytes / (1024 * 1024))} MB before compression.`,
    });
  }

  if (estimatedServerRamMB > profile.allocatedRamMB) {
    findings.push({
      severity: profile.allocatedRamMB < 2048 ? 'error' : 'warning',
      title: `Estimated RAM (~${(estimatedServerRamMB / 1024).toFixed(1)} GB) exceeds configured ${(profile.allocatedRamMB / 1024).toFixed(1)} GB`,
      detail: 'Estimate assumes active chunk loading and concurrent players. Consider trimming heavy world-gen mods, lowering view-distance, or upgrading RAM.',
    });
  } else {
    findings.push({
      severity: 'info',
      title: `Estimated RAM headroom looks reasonable (~${(estimatedServerRamMB / 1024).toFixed(1)} GB est. vs ${(profile.allocatedRamMB / 1024).toFixed(1)} GB configured)`,
      detail: 'Rough estimate only — real TPS/MSPT depends on single-thread CPU speed, farms, and chunk generation.',
    });
  }

  if (profile.storageLimitGB > 0 && estimatedDiskMB / 1024 > profile.storageLimitGB * 0.75) {
    findings.push({
      severity: 'warning',
      title: `Storage usage estimate (~${(estimatedDiskMB / 1024).toFixed(1)} GB) approaches ${profile.storageLimitGB} GB limit`,
      detail: 'Leave room for explored world chunks and automated backups.',
    });
  }

  if (uncertain.length > 0) {
    findings.push({
      severity: 'warning',
      title: `${uncertain.length} mod(s) have uncertain client/server metadata`,
      detail: `Kept in the shared list so nothing breaks silently: ${uncertain.slice(0, 5).map((m) => m.title).join(', ')}${uncertain.length > 5 ? '…' : ''}.`,
    });
  }

  if (restricted.length > 0) {
    findings.push({
      severity: 'warning',
      title: `${restricted.length} mod(s) require separate authorized download`,
      detail: 'Local or distribution-restricted files are never redistributed inside remote manifests.',
    });
  }

  const hasError = findings.some((f) => f.severity === 'error');
  const hasWarn = findings.some((f) => f.severity === 'warning');

  return {
    provider,
    status: hasError ? 'limited' : hasWarn ? 'caution' : 'good',
    isEstimate: true,
    estimatedServerRamMB,
    estimatedDiskMB,
    sharedModCount: shared.length,
    serverOnlyCount: serverOnly.length,
    clientOnlyExcludedCount: clientOnly.length,
    uncertainEnvMods: uncertain,
    restrictedMods: restricted,
    findings,
    checklistRequired: provider.exportStrategy === 'catalog-checklist' || restricted.length > 0,
  };
}
