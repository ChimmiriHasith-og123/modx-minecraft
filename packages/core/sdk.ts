import { diagnoseCrashLog, redactSensitiveLogData } from './diagnostics.ts';
import { exportMrpackBlob, generateModxLockfile } from './exporters.ts';
import { HARDWARE_PRESETS } from './optimization.ts';
import { resolveModpack, type ResolverProvider } from './resolver.ts';
import type { ModLoader, Modpack, PackModEntry, ResolutionResult } from './schemas.ts';

export interface ModpackBuilderOptions {
  minecraftVersion: string | 'auto';
  loader: ModLoader | 'auto';
  allocatedRamMB?: number;
  provider?: ResolverProvider;
}

/**
 * High-level reusable MODX Core SDK class.
 * Works independently of React, browsers, or Gemini.
 */
export class ModpackBuilder {
  private minecraftVersion: string | 'auto';
  private loader: ModLoader | 'auto';
  private allocatedRamMB: number;
  private provider?: ResolverProvider;

  constructor(options: ModpackBuilderOptions) {
    this.minecraftVersion = options.minecraftVersion;
    this.loader = options.loader;
    this.allocatedRamMB = options.allocatedRamMB ?? 4096;
    this.provider = options.provider;
  }

  public createPack(name: string, description = '', mods: PackModEntry[] = []): Modpack {
    const mc = this.minecraftVersion === 'auto' ? '1.21.1' : this.minecraftVersion;
    const loader: ModLoader = this.loader === 'auto' ? 'fabric' : this.loader;
    const basePreset =
      this.allocatedRamMB <= 2048
        ? HARDWARE_PRESETS[0]
        : this.allocatedRamMB <= 4096
        ? HARDWARE_PRESETS[1]
        : HARDWARE_PRESETS[2];
    const now = new Date().toISOString();
    return {
      id: `pack-${Date.now()}`,
      name,
      description,
      minecraftVersion: mc,
      loader,
      tags: [],
      archived: false,
      favorite: false,
      createdAt: now,
      updatedAt: now,
      hardwareProfile: { ...basePreset, allocatedRamMB: this.allocatedRamMB },
      mods,
      snapshots: [],
    };
  }

  public async resolve(pack: Modpack, customProvider?: ResolverProvider): Promise<ResolutionResult> {
    const activeProvider = customProvider ?? this.provider;
    if (!activeProvider) {
      throw new Error('A ResolverProvider instance is required to resolve dependencies.');
    }
    return resolveModpack(
      {
        minecraftVersion: pack.minecraftVersion,
        loader: pack.loader,
        mods: pack.mods,
      },
      activeProvider
    );
  }

  public lockfile(pack: Modpack) {
    return generateModxLockfile(pack);
  }

  public diagnose(logText: string) {
    return {
      diagnosis: diagnoseCrashLog(logText),
      redaction: redactSensitiveLogData(logText),
    };
  }

  public async exportMrpack(pack: Modpack, mode: 'full' | 'client' | 'server' = 'full') {
    return exportMrpackBlob(pack, mode);
  }
}
