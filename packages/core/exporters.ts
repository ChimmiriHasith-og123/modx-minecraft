import JSZip from 'jszip';
import type { ModLoader, Modpack, ModxLockfile, PackModEntry } from './schemas.ts';

function sanitizeArchiveFilename(name: string): string {
  const cleaned = name.replace(/\\/g, '/').split('/').pop() ?? 'mod.jar';
  const safe = cleaned.replace(/[^a-zA-Z0-9._+-]/g, '_');
  if (!safe || safe === '.' || safe === '..') return 'mod.jar';
  return safe;
}

function getFolderForType(projectType: PackModEntry['projectType']): string {
  switch (projectType) {
    case 'resourcepack':
      return 'resourcepacks';
    case 'shader':
      return 'shaderpacks';
    case 'datapack':
      return 'datapacks';
    default:
      return 'mods';
  }
}

function mapLoaderDependencyKey(loader: ModLoader): string {
  switch (loader) {
    case 'fabric':
      return 'fabric-loader';
    case 'quilt':
      return 'quilt-loader';
    case 'neoforge':
      return 'neoforge';
    case 'forge':
    default:
      return 'forge';
  }
}

function defaultLoaderVersion(loader: ModLoader, mcVersion: string): string {
  if (loader === 'fabric') return '0.16.10';
  if (loader === 'quilt') return '0.26.4';
  if (loader === 'neoforge') return mcVersion.startsWith('1.21') ? '21.1.120' : '20.4.239';
  return mcVersion.startsWith('1.20.1') ? '47.3.0' : '52.0.0';
}

export function generateModxLockfile(pack: Modpack): ModxLockfile {
  const sorted = [...pack.mods].sort((a, b) => a.projectId.localeCompare(b.projectId));
  return {
    schemaVersion: '1.0.0',
    packId: pack.id,
    packName: pack.name,
    minecraftVersion: pack.minecraftVersion,
    loader: pack.loader,
    loaderVersion: pack.loaderVersion ?? defaultLoaderVersion(pack.loader, pack.minecraftVersion),
    generatedAt: new Date().toISOString(),
    generator: 'MODX Core 1.0.0',
    resolutionStatus: pack.validationStatus ?? 'unresolved',
    entries: sorted.map((m) => ({
      provider: m.provider,
      projectId: m.projectId,
      slug: m.slug,
      title: m.title,
      versionId: m.versionId,
      versionNumber: m.versionNumber,
      fileName: sanitizeArchiveFilename(m.fileName),
      fileSize: m.fileSize,
      downloadUrl: m.downloadUrl,
      hashes: m.hashes,
      clientSide: m.clientSide,
      serverSide: m.serverSide,
      installedAs: m.installedAs,
      pinned: m.pinned,
      enabled: m.enabled,
      dependencies: m.dependencies,
    })),
  };
}

export interface MrpackValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  index: Record<string, unknown>;
}

export function buildModrinthIndex(
  pack: Modpack,
  mode: 'full' | 'client' | 'server' = 'full',
  customMods?: PackModEntry[]
): MrpackValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const sourceMods = (customMods ?? pack.mods).filter((m) => m.enabled);

  const filtered = sourceMods.filter((m) => {
    if (mode === 'client') return m.clientSide !== 'unsupported';
    if (mode === 'server') return m.serverSide !== 'unsupported';
    return true;
  });

  const files: Array<{
    path: string;
    hashes: { sha1: string; sha512: string };
    env: { client: string; server: string };
    downloads: string[];
    fileSize: number;
  }> = [];

  for (const mod of filtered) {
    if (mod.provider === 'local' || !mod.downloadUrl) {
      warnings.push(
        `${mod.title} has no authorized remote download URL and was excluded from the remote file list.`
      );
      continue;
    }
    const sha1 = mod.hashes.sha1 ?? '';
    const sha512 = mod.hashes.sha512 ?? '';
    if (!sha1 && !sha512) {
      warnings.push(`${mod.title} is missing cryptographic hashes (sha1/sha512).`);
    }
    const safeName = sanitizeArchiveFilename(mod.fileName);
    const folder = getFolderForType(mod.projectType);
    const archivePath = `${folder}/${safeName}`;
    if (archivePath.includes('..') || archivePath.startsWith('/')) {
      errors.push(`Unsafe archive path rejected for ${mod.title}.`);
      continue;
    }
    files.push({
      path: archivePath,
      hashes: { sha1, sha512 },
      env: {
        client: mod.clientSide === 'unsupported' ? 'unsupported' : 'required',
        server: mod.serverSide === 'unsupported' ? 'unsupported' : 'required',
      },
      downloads: [mod.downloadUrl],
      fileSize: mod.fileSize,
    });
  }

  if (filtered.length === 0) {
    warnings.push(
      'This pack currently has 0 enabled mods for this profile. Exporting a valid loader-only/vanilla .mrpack manifest.'
    );
  }
  if (files.length === 0 && filtered.length > 0 && warnings.length === 0) {
    errors.push('No exportable files with authorized URLs were found.');
  }

  const loaderKey = mapLoaderDependencyKey(pack.loader);
  const index = {
    formatVersion: 1,
    game: 'minecraft',
    versionId: `${pack.minecraftVersion}-${Date.now()}`,
    name: mode === 'full' ? pack.name : `${pack.name} (${mode})`,
    summary: pack.description || `Exported with MODX for Minecraft ${pack.minecraftVersion} (${pack.loader}).`,
    files,
    dependencies: {
      minecraft: pack.minecraftVersion,
      [loaderKey]: pack.loaderVersion ?? defaultLoaderVersion(pack.loader, pack.minecraftVersion),
    },
  };

  return { valid: errors.length === 0, errors, warnings, index };
}

export async function exportMrpackBlob(
  pack: Modpack,
  mode: 'full' | 'client' | 'server' = 'full',
  customMods?: PackModEntry[]
): Promise<{ blob: Blob; uint8: Uint8Array; fileName: string; validation: MrpackValidationResult }> {
  const validation = buildModrinthIndex(pack, mode, customMods);
  const zip = new JSZip();
  zip.file('modrinth.index.json', JSON.stringify(validation.index, null, 2));

  // Include a helpful README & MODX lockfile inside overrides for transparency
  const readme = [
    `# ${pack.name}`,
    '',
    pack.description || 'Generated with MODX — Minecraft modding. Without limits.',
    '',
    `- Minecraft: ${pack.minecraftVersion}`,
    `- Loader: ${pack.loader}`,
    `- Profile: ${mode}`,
    `- Projects included: ${(customMods ?? pack.mods).filter((m) => m.enabled).length}`,
    '',
    'Import this .mrpack file into Prism Launcher, Modrinth App, or any compatible Java launcher.',
    'MODX does not redistribute mod binaries; launchers download directly from official authorized URLs.',
  ].join('\n');
  zip.file('overrides/MODX_README.txt', readme);
  zip.file('overrides/modx.lock.json', JSON.stringify(generateModxLockfile(pack), null, 2));

  const uint8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const blob = new Blob([new Uint8Array(uint8)], { type: 'application/x-modrinth-modpack+zip' });
  const slugName = pack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack';
  const suffix = mode === 'full' ? '' : `-${mode}`;
  return {
    blob,
    uint8,
    fileName: `${slugName}${suffix}.mrpack`,
    validation,
  };
}

export function exportUniversalManifest(pack: Modpack): string {
  return JSON.stringify(
    {
      format: 'modx-universal-manifest',
      version: '1.0.0',
      name: pack.name,
      description: pack.description,
      minecraftVersion: pack.minecraftVersion,
      loader: pack.loader,
      loaderVersion: pack.loaderVersion ?? defaultLoaderVersion(pack.loader, pack.minecraftVersion),
      hardwareProfile: pack.hardwareProfile,
      mods: pack.mods.filter((m) => m.enabled).map((m) => ({
        provider: m.provider,
        projectId: m.projectId,
        slug: m.slug,
        title: m.title,
        versionId: m.versionId,
        versionNumber: m.versionNumber,
        fileName: sanitizeArchiveFilename(m.fileName),
        fileSize: m.fileSize,
        downloadUrl: m.downloadUrl,
        hashes: m.hashes,
        env: { client: m.clientSide, server: m.serverSide },
        installedAs: m.installedAs,
      })),
    },
    null,
    2
  );
}

export function exportCurseForgeCompatibleManifest(pack: Modpack): string {
  const loaderId =
    pack.loader === 'fabric'
      ? `fabric-${pack.loaderVersion ?? defaultLoaderVersion('fabric', pack.minecraftVersion)}`
      : pack.loader === 'neoforge'
      ? `neoforge-${pack.loaderVersion ?? defaultLoaderVersion('neoforge', pack.minecraftVersion)}`
      : `forge-${pack.loaderVersion ?? defaultLoaderVersion('forge', pack.minecraftVersion)}`;

  return JSON.stringify(
    {
      minecraft: {
        version: pack.minecraftVersion,
        modLoaders: [{ id: loaderId, primary: true }],
      },
      manifestType: 'minecraftModpack',
      manifestVersion: 1,
      name: pack.name,
      version: '1.0.0',
      author: 'MODX User',
      note: 'Cross-provider CurseForge-compatible manifest metadata generated by MODX. Modrinth project IDs require CurseForge mapping for direct CurseForge App import.',
      modrinthProjects: pack.mods
        .filter((m) => m.enabled)
        .map((m) => ({
          projectId: m.projectId,
          slug: m.slug,
          versionId: m.versionId,
          fileName: sanitizeArchiveFilename(m.fileName),
          required: true,
        })),
      files: [],
      overrides: 'overrides',
    },
    null,
    2
  );
}

export function exportProgressionMarkdown(pack: Modpack): string {
  const lines = [
    `# ${pack.name} — Progression Guide`,
    '',
    `Minecraft ${pack.minecraftVersion} · ${pack.loader}`,
    '',
  ];
  if (!pack.progression || pack.progression.length === 0) {
    lines.push('No progression guide has been generated for this modpack yet.');
    return lines.join('\n');
  }
  for (const stage of pack.progression) {
    lines.push(`## ${stage.stage}: ${stage.title}`, '', stage.summary, '');
    for (const obj of stage.objectives) {
      lines.push(`- [ ] ${obj}`);
    }
    if (stage.relatedMods.length > 0) {
      lines.push('', `Relevant mods: ${stage.relatedMods.join(', ')}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export async function exportDatapackZipBlob(
  files: Record<string, string>,
  packName: string
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  for (const [entryPath, content] of Object.entries(files)) {
    if (entryPath.includes('..') || entryPath.startsWith('/')) continue;
    zip.file(entryPath, content);
  }
  const uint8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const blob = new Blob([new Uint8Array(uint8)], { type: 'application/zip' });
  const slugName = packName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack';
  return { blob, fileName: `${slugName}-modx-guide-datapack.zip` };
}

function slugifyPackName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack';
}

function isSafeHttpsDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return [
      'cdn.modrinth.com',
      'edge.forgecdn.net',
      'mediafilez.forgecdn.net',
      'github.com',
      'objects.githubusercontent.com',
    ].includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Exports a versioned .modx.json manifest suitable for MODX Connect desktop handoff.
 * Strictly strips unsafe URLs and never includes executable commands or credentials.
 */
export function exportModxProjectManifest(
  pack: Modpack,
  mode: 'singleplayer' | 'client' | 'server' = 'singleplayer'
): { json: string; fileName: string; warnings: string[] } {
  const warnings: string[] = [];
  const enabled = pack.mods.filter((m) => m.enabled);
  const filtered = enabled.filter((m) => {
    if (mode === 'server') {
      if (m.projectType === 'resourcepack' || m.projectType === 'shader') return false;
      return m.serverSide !== 'unsupported';
    }
    if (mode === 'client') {
      return m.clientSide !== 'unsupported';
    }
    return true;
  });

  const files = filtered
    .filter((m) => {
      if (m.provider === 'local' || !m.downloadUrl || !isSafeHttpsDownloadUrl(m.downloadUrl)) {
        warnings.push(`${m.title} was omitted from automated downloads (local, restricted, or non-allowlisted URL).`);
        return false;
      }
      return true;
    })
    .map((m) => ({
      provider: m.provider,
      projectId: m.projectId,
      slug: m.slug,
      title: m.title,
      versionId: m.versionId,
      versionNumber: m.versionNumber,
      folder: getFolderForType(m.projectType),
      fileName: sanitizeArchiveFilename(m.fileName),
      fileSize: m.fileSize,
      downloadUrl: m.downloadUrl,
      hashes: {
        sha1: m.hashes.sha1 ?? null,
        sha512: m.hashes.sha512 ?? null,
      },
      env: {
        client: m.clientSide,
        server: m.serverSide,
      },
      required: true,
    }));

  const payload = {
    format: 'modx-connect-manifest',
    schemaVersion: '1.0.0',
    generator: 'MODX Web Platform',
    exportedAt: new Date().toISOString(),
    project: {
      id: pack.id,
      name: mode === 'singleplayer' ? pack.name : `${pack.name} (${mode})`,
      description: pack.description || '',
      kind: pack.projectKind ?? (mode === 'singleplayer' ? 'singleplayer' : 'multiplayer'),
      minecraftVersion: pack.minecraftVersion,
      loader: pack.loader,
      loaderVersion: pack.loaderVersion ?? defaultLoaderVersion(pack.loader, pack.minecraftVersion),
    },
    profile: mode,
    files,
    manualFiles: filtered
      .filter((m) => m.provider === 'local' || !m.downloadUrl || !isSafeHttpsDownloadUrl(m.downloadUrl))
      .map((m) => ({
        title: m.title,
        provider: m.provider,
        fileName: sanitizeArchiveFilename(m.fileName),
        externalUrl: m.externalUrl ?? null,
        reason: m.distributionRestricted ? 'distribution-restricted' : 'missing-authorized-url',
      })),
    security: {
      redistribution: false,
      allowShellExecution: false,
      requiresHashCheckWhenPresent: true,
    },
  };

  return {
    json: JSON.stringify(payload, null, 2),
    fileName: `${slugifyPackName(pack.name)}${mode === 'singleplayer' ? '' : `-${mode}`}.modx.json`,
    warnings,
  };
}

/**
 * Exports a CurseForge-compatible ZIP package (manifest.json + modlist.html + overrides).
 * Never redistributes JAR binaries.
 */
export async function exportCurseForgeZipBlob(
  pack: Modpack
): Promise<{ blob: Blob; uint8: Uint8Array; fileName: string }> {
  const zip = new JSZip();
  zip.file('manifest.json', exportCurseForgeCompatibleManifest(pack));
  const enabled = pack.mods.filter((m) => m.enabled);
  const modListItems = enabled.map((m) => {
    const safeTitle = m.title.replace(/[<>&"]/g, '');
    const safeAuthor = m.author.replace(/[<>&"]/g, '');
    const href = m.externalUrl && m.externalUrl.startsWith('https://') ? m.externalUrl : '';
    return href
      ? `<li><a href="${href}">${safeTitle}</a> (by ${safeAuthor}) — ${m.versionNumber}</li>`
      : `<li>${safeTitle} (by ${safeAuthor}) — ${m.versionNumber}</li>`;
  });
  zip.file('modlist.html', `<ul>\n${modListItems.join('\n')}\n</ul>\n`);
  zip.file(
    'overrides/MODX_NOTE.txt',
    [
      `${pack.name} — CurseForge-Compatible Export`,
      `Minecraft ${pack.minecraftVersion} · ${pack.loader}`,
      '',
      'MODX does not redistribute third-party mod JAR files.',
      'Projects originating from Modrinth may require manual mapping when imported into CurseForge App.',
    ].join('\n')
  );
  zip.file('overrides/modx.lock.json', JSON.stringify(generateModxLockfile(pack), null, 2));

  const uint8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const blob = new Blob([new Uint8Array(uint8)], { type: 'application/zip' });
  return {
    blob,
    uint8,
    fileName: `${slugifyPackName(pack.name)}-curseforge-compat.zip`,
  };
}

/**
 * Exports a transparent Manual Install ZIP containing README, checklist, and manifest metadata.
 * Clearly directs users to official authorized download pages instead of redistributing JARs.
 */
export async function exportManualInstallZipBlob(
  pack: Modpack
): Promise<{
  blob: Blob;
  uint8: Uint8Array;
  fileName: string;
  exportKind: 'requires-manual-downloads' | 'documentation-only';
}> {
  const zip = new JSZip();
  const enabled = pack.mods.filter((m) => m.enabled);
  const javaHint =
    pack.minecraftVersion.startsWith('1.21') ||
    pack.minecraftVersion.startsWith('1.20.5') ||
    pack.minecraftVersion.startsWith('1.20.6')
      ? 'Java 21 or newer'
      : 'Java 17 or newer';

  const readmeFirst = [
    `# README FIRST — ${pack.name}`,
    '',
    `**Export classification:** ${enabled.length > 0 ? 'Documentation + Manifest (requires manual downloads from official links)' : 'Documentation-only (0 enabled mods — loader/vanilla setup)'}`,
    `**Minecraft:** ${pack.minecraftVersion}  `,
    `**Loader:** ${pack.loader}${pack.loaderVersion ? ` (${pack.loaderVersion})` : ''}  `,
    `**Recommended Java:** ${javaHint}`,
    '',
    '## Quick Start (Windows)',
    '- **Prism Launcher / Modrinth App / ATLauncher**: Prefer importing the `.mrpack` export instead of manual copying.',
    '- **SKlauncher**: Create a new Installation with a dedicated custom Game Directory (e.g. `%APPDATA%\\MODX-Instances\\<pack-name>`) to keep worlds isolated, install the matching loader, then copy downloaded `.jar` files into `mods/`.',
    '- **Official Minecraft Launcher**: Edit your modded Installation to use a separate Game Directory before copying files into `mods/`.',
    '',
    '## Quick Start (Android — PojavLauncher / MJ Launcher)',
    '- Storage locations vary by Android version due to scoped storage. Use your launcher’s built-in file picker or instance manager rather than assuming a single universal path.',
    '- Use conservative RAM allocation and test without heavy shaders first.',
    '',
    '## Safety & World Preservation',
    '- MODX **never** redistributes third-party mod JAR binaries or asks for your Minecraft account password.',
    '- Always back up `saves/` before adding, updating, or removing mods.',
    '- Mods marked `[Manual Download Required]` have restricted distribution flags and must be downloaded from their official project page.',
    '',
    '## Troubleshooting',
    `- \`UnsupportedClassVersionError\`: switch launcher runtime to ${javaHint}.`,
    '- Missing dependency crash: reopen the pack in MODX → My Modpacks → **Validate**.',
    '',
    'See `INSTALL_GUIDE.md` for the full clickable file checklist.',
  ].join('\n');

  const lines = [
    `# ${pack.name} — Manual Installation Guide & Checklist`,
    '',
    `Minecraft: **${pack.minecraftVersion}** | Loader: **${pack.loader}** | Java: **${javaHint}**`,
    '',
    '## Important',
    'MODX never redistributes third-party mod binaries. Download each file from its official authorized link below and place it inside the listed folder of your isolated Minecraft instance.',
    '',
    '## Folder Placement Rules',
    '- Mods (`*.jar`) → `mods/`',
    '- Resource packs (`*.zip`) → `resourcepacks/`',
    '- Shader packs (`*.zip`) → `shaderpacks/`',
    '- Datapacks (`*.zip`) → `saves/<world>/datapacks/`',
    '',
    '## File Checklist',
    ...(enabled.length === 0
      ? ['- *(No enabled mods — this pack is currently loader/vanilla-only.)*']
      : enabled.map((m) => {
          const folder = getFolderForType(m.projectType);
          const url = m.externalUrl || (isSafeHttpsDownloadUrl(m.downloadUrl) ? m.downloadUrl : '');
          const status = m.distributionRestricted ? ' [Manual Download Required]' : '';
          return `- [ ] **${m.title}** \`${m.versionNumber}\` → \`${folder}/${sanitizeArchiveFilename(m.fileName)}\`${status}${url ? ` — ${url}` : ''}`;
        })),
  ];

  zip.file('README-FIRST.md', readmeFirst);
  zip.file('INSTALL_GUIDE.md', lines.join('\n'));
  zip.file('modx.lock.json', JSON.stringify(generateModxLockfile(pack), null, 2));
  const connectManifest = exportModxProjectManifest(pack, 'singleplayer');
  zip.file(connectManifest.fileName, connectManifest.json);

  const uint8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const blob = new Blob([new Uint8Array(uint8)], { type: 'application/zip' });
  return {
    blob,
    uint8,
    fileName: `${slugifyPackName(pack.name)}-manual-install.zip`,
    exportKind: enabled.length > 0 ? 'requires-manual-downloads' : 'documentation-only',
  };
}

/**
 * Exports an exact-version checklist for catalog-only hosts like Aternos.
 */
export function exportAternosChecklistMarkdown(pack: Modpack): { markdown: string; fileName: string } {
  const enabled = pack.mods.filter(
    (m) => m.enabled && m.projectType !== 'resourcepack' && m.projectType !== 'shader' && m.serverSide !== 'unsupported'
  );
  const uncertain = enabled.filter((m) => m.serverSide === 'unknown' || m.clientSide === 'unknown');
  const lines = [
    `# ${pack.name} — Aternos Installation Checklist`,
    '',
    `> **Important**: Aternos does **not** support uploading custom \`.mrpack\` or \`.zip\` modpacks directly. Install each mod individually from the Aternos Mods catalog and match the exact versions below.`,
    '',
    `- **Minecraft Version**: ${pack.minecraftVersion}`,
    `- **Modloader**: ${pack.loader}`,
    `- **Storage Cap (Published)**: 4 GB total across world, mods, and configs`,
    `- **Server Mods to Check**: ${enabled.length}`,
    '',
    '## Step 1: Software Setup',
    `1. Open **Software** on Aternos.`,
    `2. Select **${pack.loader}** → Minecraft **${pack.minecraftVersion}**.`,
    '',
    '## Step 2: Install Server Mods One by One',
    ...enabled.map((m) => {
      const envTag = m.serverSide === 'unknown' ? ' *(uncertain env — verify)*' : '';
      return `- [ ] **${m.title}** — target version \`${m.versionNumber}\`${envTag}${m.externalUrl ? ` (${m.externalUrl})` : ''}`;
    }),
    '',
    ...(uncertain.length > 0
      ? [
          '## Uncertain Environment Warnings',
          'These mods lacked clear server-side declarations. Test carefully before inviting players:',
          ...uncertain.map((m) => `- ${m.title} (\`${m.slug}\`)`),
          '',
        ]
      : []),
    '## Step 3: Client Setup for Friends',
    'Share the matching MODX client `.mrpack` export with friends so their client mods match your server.',
  ];
  return {
    markdown: lines.join('\n'),
    fileName: `${slugifyPackName(pack.name)}-aternos-checklist.md`,
  };
}

/**
 * Exports a dedicated server package ZIP (no client-only visual assets, no JAR redistribution,
 * no executable scripts — plain human-readable startup instructions only).
 */
export async function exportDedicatedServerPackageBlob(
  pack: Modpack,
  hostName = 'Self-Hosted Dedicated Server',
  installSteps: string[] = []
): Promise<{ blob: Blob; uint8: Uint8Array; fileName: string }> {
  const zip = new JSZip();
  const enabled = pack.mods.filter((m) => m.enabled);
  const serverMods = enabled.filter(
    (m) => m.projectType !== 'resourcepack' && m.projectType !== 'shader' && m.serverSide !== 'unsupported'
  );
  const excludedClient = enabled.filter(
    (m) => m.projectType === 'resourcepack' || m.projectType === 'shader' || m.serverSide === 'unsupported'
  );
  const uncertain = serverMods.filter((m) => m.serverSide === 'unknown' || m.clientSide === 'unknown');

  const javaHint = pack.minecraftVersion.startsWith('1.21') || pack.minecraftVersion.startsWith('1.20.5') || pack.minecraftVersion.startsWith('1.20.6')
    ? 'Java 21 or newer'
    : 'Java 17 or newer';

  const guide = [
    `# ${pack.name} — Dedicated Server Package`,
    '',
    `- **Target Host**: ${hostName}`,
    `- **Minecraft Version**: ${pack.minecraftVersion}`,
    `- **Modloader**: ${pack.loader}`,
    `- **Recommended Java**: ${javaHint}`,
    `- **Server Mods**: ${serverMods.length}`,
    `- **Client-Only / Visual Assets Excluded**: ${excludedClient.length}`,
    `- **Uncertain Env Mods (Verify Manually)**: ${uncertain.length}`,
    '',
    '## Host Setup Steps',
    ...(installSteps.length > 0
      ? installSteps.map((s, idx) => `${idx + 1}. ${s}`)
      : [
          '1. Install the matching dedicated server loader for your Minecraft version.',
          '2. Download the required server mods listed in `mod-checklist.md` into `mods/`.',
          '3. Review `eula.txt` and set `eula=true` only after reading Mojang\'s EULA.',
          '4. Keep backups of `world/` before every mod update.',
        ]),
    '',
    '## Security Note',
    'MODX never bundles executable server scripts or redistributes third-party JAR binaries.',
  ].join('\n');

  const checklist = [
    `# Server Mod Checklist (${serverMods.length} mods)`,
    '',
    ...serverMods.map((m) => {
      const flag = m.serverSide === 'unknown' ? ' [UNCERTAIN ENV]' : '';
      const url = m.externalUrl || (isSafeHttpsDownloadUrl(m.downloadUrl) ? m.downloadUrl : '');
      return `- [ ] ${m.title} \`${m.versionNumber}\` (\`${sanitizeArchiveFilename(m.fileName)}\`)${flag}${url ? ` — ${url}` : ''}`;
    }),
  ].join('\n');

  const startInstructions = [
    `${pack.name} — Safe Startup Notes`,
    `Required Java: ${javaHint}`,
    `Loader: ${pack.loader} for Minecraft ${pack.minecraftVersion}`,
    '',
    'Example manual command (adjust -Xmx to leave RAM free for your OS):',
    'java -Xms2G -Xmx4G -jar server.jar nogui',
    '',
    'For modern Forge / NeoForge, use the official unix_args.txt or win_args.txt generated by the loader installer.',
  ].join('\n');

  const readmeFirst = [
    `# README FIRST — ${pack.name} Server Package`,
    '',
    `**Export classification:** Documentation + Manifest (${serverMods.length} server mod(s) listed — download JARs from official links; no JARs or executable scripts are bundled).`,
    `**Target Host:** ${hostName}`,
    `**Minecraft / Loader:** ${pack.minecraftVersion} · ${pack.loader}`,
    `**Recommended Java:** ${javaHint}`,
    '',
    'Start with `SERVER_SETUP_GUIDE.md`, check off every file in `mod-checklist.md`, and review `server-env-report.json` for excluded client-only visuals and uncertain environment declarations.',
    'Always back up `world/` before updating mods.',
  ].join('\n');

  zip.file('README-FIRST.md', readmeFirst);
  zip.file('SERVER_SETUP_GUIDE.md', guide);
  zip.file('mod-checklist.md', checklist);
  zip.file('start-instructions.txt', startInstructions);
  zip.file(
    'server-env-report.json',
    JSON.stringify(
      {
        packName: pack.name,
        minecraftVersion: pack.minecraftVersion,
        loader: pack.loader,
        targetHost: hostName,
        serverModCount: serverMods.length,
        excludedClientOnly: excludedClient.map((m) => ({ title: m.title, slug: m.slug, type: m.projectType })),
        uncertainEnvMods: uncertain.map((m) => ({ title: m.title, slug: m.slug, client: m.clientSide, server: m.serverSide })),
        generatedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  zip.file('modx.lock.json', JSON.stringify(generateModxLockfile(pack), null, 2));

  const uint8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const blob = new Blob([new Uint8Array(uint8)], { type: 'application/zip' });
  return {
    blob,
    uint8,
    fileName: `${slugifyPackName(pack.name)}-server-package.zip`,
  };
}

