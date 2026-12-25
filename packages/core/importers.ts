import JSZip from 'jszip';
import type { ModLoader, ModxLockfile } from './schemas.ts';

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024; // 50 MB safety limit
const MAX_ENTRY_COUNT = 2500;
const MAX_METADATA_BYTES = 512 * 1024; // 512 KB per metadata file

export interface ImportedModReference {
  source: 'mrpack' | 'modx-lock' | 'curseforge' | 'jar' | 'text';
  identifier: string;
  titleHint: string;
  versionHint?: string;
  fileName?: string;
  downloadUrl?: string;
  hashes?: { sha1?: string; sha512?: string };
  fileSize?: number;
  projectId?: string;
  loaderHint?: ModLoader;
  mcVersionHint?: string;
  rawDependencies?: string[];
}

export interface ImportInspectionResult {
  format: 'mrpack' | 'modx-lock' | 'curseforge' | 'jar' | 'zip' | 'text' | 'unknown';
  packNameHint?: string;
  minecraftVersionHint?: string;
  loaderHint?: ModLoader;
  items: ImportedModReference[];
  warnings: string[];
  errors: string[];
}

function isSafeZipPath(entryPath: string): boolean {
  if (!entryPath) return false;
  if (entryPath.startsWith('/') || entryPath.includes('\\')) return false;
  const parts = entryPath.split('/');
  return !parts.some((part) => part === '..');
}

async function readZipEntryTextSafe(file: JSZip.JSZipObject): Promise<string | null> {
  const bytes = await file.async('uint8array');
  if (bytes.byteLength > MAX_METADATA_BYTES) return null;
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

/**
 * Safely inspects an imported JAR archive metadata without executing any code.
 * Supports fabric.mod.json, quilt.mod.json, META-INF/mods.toml, and META-INF/neoforge.mods.toml.
 */
export async function inspectJarMetadata(buffer: ArrayBuffer | Uint8Array): Promise<ImportInspectionResult> {
  const warnings: string[] = [];
  const errors: string[] = [];
  const byteLen = buffer instanceof ArrayBuffer ? buffer.byteLength : buffer.byteLength;
  if (byteLen > MAX_ARCHIVE_BYTES) {
    return {
      format: 'jar',
      items: [],
      warnings,
      errors: [`JAR file exceeds safety size limit (${Math.round(MAX_ARCHIVE_BYTES / (1024 * 1024))} MB).`],
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return {
      format: 'jar',
      items: [],
      warnings,
      errors: ['Archive could not be parsed as a valid JAR/ZIP file (possibly corrupted or truncated).'],
    };
  }

  const entryNames = Object.keys(zip.files);
  if (entryNames.length > MAX_ENTRY_COUNT) {
    return {
      format: 'jar',
      items: [],
      warnings,
      errors: ['Archive contains too many entries and was rejected by archive safety limits.'],
    };
  }

  for (const name of entryNames) {
    if (!isSafeZipPath(name)) {
      return {
        format: 'jar',
        items: [],
        warnings,
        errors: ['Archive contains unsafe relative path segments and was rejected.'],
      };
    }
  }

  // 1. fabric.mod.json
  const fabricEntry = zip.file('fabric.mod.json');
  if (fabricEntry) {
    const raw = await readZipEntryTextSafe(fabricEntry);
    if (raw) {
      try {
        const meta = JSON.parse(raw) as {
          id?: string;
          name?: string;
          version?: string;
          depends?: Record<string, string | string[]>;
        };
        const deps = meta.depends ? Object.keys(meta.depends).filter((d) => d !== 'java' && d !== 'minecraft' && d !== 'fabricloader') : [];
        return {
          format: 'jar',
          loaderHint: 'fabric',
          items: [
            {
              source: 'jar',
              identifier: meta.id ?? 'unknown-fabric-mod',
              titleHint: meta.name ?? meta.id ?? 'Fabric Mod',
              versionHint: meta.version,
              loaderHint: 'fabric',
              mcVersionHint: typeof meta.depends?.minecraft === 'string' ? meta.depends.minecraft : undefined,
              rawDependencies: deps,
            },
          ],
          warnings,
          errors,
        };
      } catch {
        warnings.push('fabric.mod.json was found but could not be parsed as valid JSON.');
      }
    }
  }

  // 2. quilt.mod.json
  const quiltEntry = zip.file('quilt.mod.json');
  if (quiltEntry) {
    const raw = await readZipEntryTextSafe(quiltEntry);
    if (raw) {
      try {
        const meta = JSON.parse(raw) as {
          quilt_loader?: { id?: string; version?: string; metadata?: { name?: string }; depends?: Array<{ id?: string }> };
        };
        const q = meta.quilt_loader;
        return {
          format: 'jar',
          loaderHint: 'quilt',
          items: [
            {
              source: 'jar',
              identifier: q?.id ?? 'unknown-quilt-mod',
              titleHint: q?.metadata?.name ?? q?.id ?? 'Quilt Mod',
              versionHint: q?.version,
              loaderHint: 'quilt',
              rawDependencies: (q?.depends ?? []).map((d) => d.id ?? '').filter(Boolean),
            },
          ],
          warnings,
          errors,
        };
      } catch {
        warnings.push('quilt.mod.json was found but could not be parsed as valid JSON.');
      }
    }
  }

  // 3. META-INF/neoforge.mods.toml or META-INF/mods.toml
  const tomlEntry = zip.file('META-INF/neoforge.mods.toml') ?? zip.file('META-INF/mods.toml');
  if (tomlEntry) {
    const isNeo = tomlEntry.name.includes('neoforge');
    const raw = await readZipEntryTextSafe(tomlEntry);
    if (raw) {
      const modId = raw.match(/modId\s*=\s*["']([^"']+)["']/)?.[1] ?? 'unknown-forge-mod';
      const displayName = raw.match(/displayName\s*=\s*["']([^"']+)["']/)?.[1] ?? modId;
      const version = raw.match(/version\s*=\s*["']([^"']+)["']/)?.[1];
      return {
        format: 'jar',
        loaderHint: isNeo ? 'neoforge' : 'forge',
        items: [
          {
            source: 'jar',
            identifier: modId,
            titleHint: displayName,
            versionHint: version,
            loaderHint: isNeo ? 'neoforge' : 'forge',
          },
        ],
        warnings,
        errors,
      };
    }
  }

  return {
    format: 'jar',
    items: [],
    warnings: ['No supported mod metadata file (fabric.mod.json, quilt.mod.json, or mods.toml) was found inside the archive.'],
    errors,
  };
}

export async function inspectMrpackArchive(buffer: ArrayBuffer | Uint8Array): Promise<ImportInspectionResult> {
  const byteLen = buffer instanceof ArrayBuffer ? buffer.byteLength : buffer.byteLength;
  if (byteLen > MAX_ARCHIVE_BYTES) {
    return {
      format: 'mrpack',
      items: [],
      warnings: [],
      errors: [`Archive exceeds safety limit (${Math.round(MAX_ARCHIVE_BYTES / (1024 * 1024))} MB).`],
    };
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return {
      format: 'mrpack',
      items: [],
      warnings: [],
      errors: ['File is not a valid .mrpack / ZIP archive.'],
    };
  }

  const indexFile = zip.file('modrinth.index.json');
  if (!indexFile) {
    // Check if it's a CurseForge ZIP with manifest.json
    const cfFile = zip.file('manifest.json');
    if (cfFile) {
      const cfText = await readZipEntryTextSafe(cfFile);
      if (cfText) return parseJsonManifestText(cfText);
    }
    return {
      format: 'zip',
      items: [],
      warnings: ['ZIP archive does not contain modrinth.index.json or CurseForge manifest.json.'],
      errors: [],
    };
  }

  const raw = await readZipEntryTextSafe(indexFile);
  if (!raw) {
    return {
      format: 'mrpack',
      items: [],
      warnings: [],
      errors: ['modrinth.index.json is missing or exceeds safe metadata size limit.'],
    };
  }

  try {
    const index = JSON.parse(raw) as {
      name?: string;
      dependencies?: Record<string, string>;
      files?: Array<{
        path?: string;
        hashes?: { sha1?: string; sha512?: string };
        downloads?: string[];
        fileSize?: number;
      }>;
    };

    const deps = index.dependencies ?? {};
    let loaderHint: ModLoader | undefined;
    if (deps['fabric-loader']) loaderHint = 'fabric';
    else if (deps['neoforge']) loaderHint = 'neoforge';
    else if (deps['quilt-loader']) loaderHint = 'quilt';
    else if (deps['forge']) loaderHint = 'forge';

    const items: ImportedModReference[] = (index.files ?? []).map((f) => {
      const fileName = (f.path ?? '').split('/').pop() ?? 'unknown.jar';
      const cleanedTitle = fileName
        .replace(/\.jar$|\.zip$/i, '')
        .replace(/[-_+][0-9].*$/, '')
        .replace(/[-_]/g, ' ')
        .trim();
      return {
        source: 'mrpack' as const,
        identifier: fileName,
        titleHint: cleanedTitle || fileName,
        fileName,
        downloadUrl: f.downloads?.[0],
        hashes: f.hashes,
        fileSize: f.fileSize,
        loaderHint,
        mcVersionHint: deps.minecraft,
      };
    });

    return {
      format: 'mrpack',
      packNameHint: index.name,
      minecraftVersionHint: deps.minecraft,
      loaderHint,
      items,
      warnings: [],
      errors: [],
    };
  } catch {
    return {
      format: 'mrpack',
      items: [],
      warnings: [],
      errors: ['modrinth.index.json contains invalid JSON.'],
    };
  }
}

export function parseJsonManifestText(rawText: string): ImportInspectionResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return { format: 'unknown', items: [], warnings: [], errors: ['Invalid JSON file.'] };
  }

  // MODX lockfile
  if (parsed.schemaVersion && Array.isArray(parsed.entries)) {
    const lock = parsed as unknown as ModxLockfile;
    return {
      format: 'modx-lock',
      packNameHint: lock.packName,
      minecraftVersionHint: lock.minecraftVersion,
      loaderHint: lock.loader,
      items: lock.entries.map((e) => ({
        source: 'modx-lock' as const,
        identifier: e.slug || e.projectId,
        projectId: e.projectId,
        titleHint: e.title,
        versionHint: e.versionNumber,
        fileName: e.fileName,
        downloadUrl: e.downloadUrl,
        hashes: e.hashes,
        fileSize: e.fileSize,
      })),
      warnings: [],
      errors: [],
    };
  }

  // CurseForge manifest.json
  if (parsed.manifestType === 'minecraftModpack' && parsed.minecraft) {
    const mc = parsed.minecraft as { version?: string; modLoaders?: Array<{ id?: string }> };
    const loaderId = mc.modLoaders?.[0]?.id ?? '';
    let loaderHint: ModLoader | undefined;
    if (loaderId.startsWith('fabric')) loaderHint = 'fabric';
    else if (loaderId.startsWith('neoforge')) loaderHint = 'neoforge';
    else if (loaderId.startsWith('quilt')) loaderHint = 'quilt';
    else if (loaderId.startsWith('forge')) loaderHint = 'forge';

    const modrinthProjects = Array.isArray(parsed.modrinthProjects)
      ? (parsed.modrinthProjects as Array<{ projectId?: string; slug?: string; fileName?: string }>)
      : [];
    const cfFiles = Array.isArray(parsed.files)
      ? (parsed.files as Array<{ projectID?: number; fileID?: number }>)
      : [];

    const items: ImportedModReference[] = modrinthProjects.length > 0
      ? modrinthProjects.map((p) => ({
          source: 'curseforge' as const,
          identifier: p.slug ?? p.projectId ?? 'unknown',
          projectId: p.projectId,
          titleHint: p.slug ?? p.projectId ?? 'Mod',
          fileName: p.fileName,
        }))
      : cfFiles.map((f) => ({
          source: 'curseforge' as const,
          identifier: `cf-${f.projectID ?? 'unknown'}`,
          titleHint: `CurseForge Project ${f.projectID ?? ''}`,
        }));

    const warnings =
      cfFiles.length > 0 && modrinthProjects.length === 0
        ? ['CurseForge numeric project IDs require a CurseForge API key to automatically resolve metadata. Unknown projects are preserved in preview.']
        : [];

    return {
      format: 'curseforge',
      packNameHint: typeof parsed.name === 'string' ? parsed.name : undefined,
      minecraftVersionHint: mc.version,
      loaderHint,
      items,
      warnings,
      errors: [],
    };
  }

  return {
    format: 'unknown',
    items: [],
    warnings: ['Unrecognized JSON manifest format. Expected MODX lockfile, modrinth.index.json, or CurseForge manifest.json.'],
    errors: [],
  };
}

export function parsePlainTextModList(text: string): ImportInspectionResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[•*\-\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 2 && !l.startsWith('#'));

  return {
    format: 'text',
    items: lines.slice(0, 150).map((line) => ({
      source: 'text' as const,
      identifier: line,
      titleHint: line,
    })),
    warnings:
      lines.length > 150 ? ['List truncated to first 150 entries for responsive provider lookup.'] : [],
    errors: [],
  };
}

const AUTHORIZED_DOWNLOAD_HOSTS = new Set([
  'cdn.modrinth.com',
  'edge.forgecdn.net',
  'mediafilez.forgecdn.net',
  'github.com',
  'objects.githubusercontent.com',
]);

/**
 * Validates that a remote download URL uses HTTPS and belongs to an authorized mod host.
 * Rejects private IPs, credentials, javascript:/data: URLs, and arbitrary origins.
 */
export function isAuthorizedDownloadUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return AUTHORIZED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export interface WorldZipInspectionResult {
  valid: boolean;
  worldName?: string;
  hasLevelDat: boolean;
  datapackCount: number;
  datapackNames: string[];
  hasRegionFiles: boolean;
  warnings: string[];
  errors: string[];
}

/**
 * Safely inspects a Minecraft world save ZIP archive without executing code or writing files.
 */
export async function inspectWorldZip(
  buffer: ArrayBuffer | Uint8Array,
  fallbackName = 'Imported World'
): Promise<WorldZipInspectionResult> {
  const byteLen = buffer.byteLength;
  if (byteLen > MAX_ARCHIVE_BYTES) {
    return {
      valid: false,
      hasLevelDat: false,
      datapackCount: 0,
      datapackNames: [],
      hasRegionFiles: false,
      warnings: [],
      errors: [`World archive exceeds browser inspection safety limit (${Math.round(MAX_ARCHIVE_BYTES / (1024 * 1024))} MB). You can still record world metadata manually.`],
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return {
      valid: false,
      hasLevelDat: false,
      datapackCount: 0,
      datapackNames: [],
      hasRegionFiles: false,
      warnings: [],
      errors: ['World archive could not be read as a valid ZIP file.'],
    };
  }

  const names = Object.keys(zip.files);
  if (names.length > MAX_ENTRY_COUNT * 4) {
    return {
      valid: false,
      hasLevelDat: false,
      datapackCount: 0,
      datapackNames: [],
      hasRegionFiles: false,
      warnings: [],
      errors: ['World archive contains too many entries for safe client-side inspection.'],
    };
  }

  for (const name of names) {
    if (!isSafeZipPath(name)) {
      return {
        valid: false,
        hasLevelDat: false,
        datapackCount: 0,
        datapackNames: [],
        hasRegionFiles: false,
        warnings: [],
        errors: [`Unsafe archive path rejected: ${name}`],
      };
    }
  }

  const levelDatEntry = names.find((n) => n === 'level.dat' || n.endsWith('/level.dat'));
  const worldRoot = levelDatEntry && levelDatEntry.includes('/')
    ? levelDatEntry.split('/')[0]
    : undefined;
  const datapackNames = names
    .filter((n) => /(^|\/)datapacks\/[^/]+\.(zip)$/i.test(n))
    .map((n) => n.split('/').pop() ?? n);
  const hasRegionFiles = names.some((n) => /(^|\/)region\/r\.-?\d+\.-?\d+\.mca$/i.test(n));

  const warnings: string[] = [];
  if (!levelDatEntry) {
    warnings.push('No level.dat found. Verify this ZIP contains a Minecraft Java Edition world folder.');
  }
  warnings.push('Always back up existing worlds before overwriting or upgrading Minecraft versions.');

  return {
    valid: Boolean(levelDatEntry),
    worldName: worldRoot || fallbackName,
    hasLevelDat: Boolean(levelDatEntry),
    datapackCount: datapackNames.length,
    datapackNames,
    hasRegionFiles,
    warnings,
    errors: [],
  };
}

export interface AssetZipInspectionResult {
  valid: boolean;
  detectedKind: 'datapack' | 'resourcepack' | 'shader' | 'unknown';
  packFormat?: number;
  description?: string;
  requiredRenderingDep?: string;
  warnings: string[];
  errors: string[];
}

/**
 * Safely inspects a data pack, resource pack, or shader pack ZIP without executing any code.
 */
export async function inspectPackAssetZip(
  buffer: ArrayBuffer | Uint8Array,
  expectedKind?: 'datapack' | 'resourcepack' | 'shader'
): Promise<AssetZipInspectionResult> {
  if (buffer.byteLength > MAX_ARCHIVE_BYTES) {
    return {
      valid: false,
      detectedKind: expectedKind ?? 'unknown',
      warnings: [],
      errors: [`Archive exceeds safety limit (${Math.round(MAX_ARCHIVE_BYTES / (1024 * 1024))} MB).`],
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return {
      valid: false,
      detectedKind: expectedKind ?? 'unknown',
      warnings: [],
      errors: ['File could not be parsed as a valid ZIP archive.'],
    };
  }

  const names = Object.keys(zip.files);
  if (names.length > MAX_ENTRY_COUNT * 2) {
    return {
      valid: false,
      detectedKind: expectedKind ?? 'unknown',
      warnings: [],
      errors: ['Archive contains too many entries and was rejected by safety limits.'],
    };
  }

  for (const name of names) {
    if (!isSafeZipPath(name)) {
      return {
        valid: false,
        detectedKind: expectedKind ?? 'unknown',
        warnings: [],
        errors: [`Unsafe archive path rejected: ${name}`],
      };
    }
  }

  const hasShadersFolder = names.some((n) => /(^|\/)shaders\/.+\.(fsh|vsh|glsl|properties)$/i.test(n));
  const hasDataFolder = names.some((n) => /(^|\/)data\/[^/]+\//i.test(n));
  const hasAssetsFolder = names.some((n) => /(^|\/)assets\/[^/]+\//i.test(n));

  let packFormat: number | undefined;
  let description: string | undefined;
  const warnings: string[] = [];

  const mcmetaEntry = zip.file('pack.mcmeta') ?? names.map((n) => (n.endsWith('/pack.mcmeta') ? zip.file(n) : null)).find(Boolean);
  if (mcmetaEntry) {
    const raw = await readZipEntryTextSafe(mcmetaEntry);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { pack?: { pack_format?: number; description?: unknown } };
        if (typeof parsed.pack?.pack_format === 'number') {
          packFormat = parsed.pack.pack_format;
        }
        if (typeof parsed.pack?.description === 'string') {
          description = parsed.pack.description;
        }
      } catch {
        warnings.push('pack.mcmeta was found but could not be parsed as JSON.');
      }
    }
  }

  let detectedKind: AssetZipInspectionResult['detectedKind'] = 'unknown';
  if (hasShadersFolder) {
    detectedKind = 'shader';
  } else if (hasDataFolder && !hasAssetsFolder) {
    detectedKind = 'datapack';
  } else if (hasAssetsFolder) {
    detectedKind = 'resourcepack';
  } else if (expectedKind) {
    detectedKind = expectedKind;
  }

  const requiredRenderingDep =
    detectedKind === 'shader' ? 'Iris (Fabric/NeoForge) or Oculus (Forge)' : undefined;

  if (detectedKind === 'unknown') {
    warnings.push('Could not confirm pack structure (expected pack.mcmeta with data/, assets/, or shaders/).');
  }
  if (detectedKind === 'shader') {
    warnings.push('Shader packs are client-only visual assets and are excluded from dedicated server exports.');
  }
  if (detectedKind === 'resourcepack') {
    warnings.push('Resource packs are client-only visual assets and are excluded from dedicated server exports.');
  }

  return {
    valid: Boolean(mcmetaEntry || hasShadersFolder),
    detectedKind,
    packFormat,
    description,
    requiredRenderingDep,
    warnings,
    errors: [],
  };
}

