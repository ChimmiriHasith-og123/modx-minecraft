#!/usr/bin/env tsx
/**
 * MODX Core CLI
 * Usage:
 *   npx tsx packages/core/cli.ts search <query>
 *   npx tsx packages/core/cli.ts diagnose <path-to-log>
 *   npx tsx packages/core/cli.ts validate <path-to-lockfile.json>
 */
import fs from 'node:fs';
import { diagnoseCrashLog, parseJsonManifestText } from './index.ts';

const [, , command, arg] = process.argv;

async function main() {
  if (!command || command === 'help') {
    console.log('MODX CLI');
    console.log('  search <query>           Search live Modrinth catalog');
    console.log('  diagnose <log-file>      Analyze a Minecraft crash report or latest.log');
    console.log('  validate <manifest.json> Inspect and validate a MODX lockfile or manifest');
    return;
  }

  if (command === 'search') {
    if (!arg) throw new Error('Missing search query.');
    const url = new URL('https://api.modrinth.com/v2/search');
    url.searchParams.set('query', arg);
    url.searchParams.set('limit', '10');
    const res = await fetch(url, { headers: { 'User-Agent': 'modx-minecraft-cli/1.0.0' } });
    if (!res.ok) throw new Error(`Modrinth returned HTTP ${res.status}`);
    const data = (await res.json()) as {
      hits: Array<{ title: string; slug: string; author: string; downloads: number; project_type: string }>;
    };
    for (const hit of data.hits) {
      console.log(`${hit.title} (${hit.slug}) — ${hit.author} · ${hit.project_type} · ${hit.downloads.toLocaleString()} downloads`);
    }
    return;
  }

  if (command === 'diagnose') {
    if (!arg) throw new Error('Missing log file path.');
    const text = fs.readFileSync(arg, 'utf8');
    const result = diagnoseCrashLog(text);
    console.log(result.summary);
    for (const issue of result.issues) {
      console.log(`[${issue.severity.toUpperCase()} / ${issue.confidence}] ${issue.title}`);
      console.log(`  Fix: ${issue.recommendedRepair}`);
    }
    return;
  }

  if (command === 'validate') {
    if (!arg) throw new Error('Missing manifest file path.');
    const raw = fs.readFileSync(arg, 'utf8');
    const parsed = parseJsonManifestText(raw);
    console.log(`Format: ${parsed.format}`);
    console.log(`Pack: ${parsed.packNameHint ?? 'Unknown'} (MC ${parsed.minecraftVersionHint ?? '?'}, ${parsed.loaderHint ?? '?'})`);
    console.log(`Entries: ${parsed.items.length}`);
    for (const err of parsed.errors) console.error(`ERROR: ${err}`);
    for (const warn of parsed.warnings) console.warn(`WARN: ${warn}`);
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
