#!/usr/bin/env node
/**
 * Cross-platform interactive setup helper for MODX.
 * Checks Node.js >= 20, installs dependencies if missing, prepares .env from
 * .env.example (never printing secret values), and reports optional key status.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

function fail(message) {
  console.error(`\n[MODX Setup] Error: ${message}\n`);
  process.exit(1);
}

const major = Number(process.versions.node.split('.')[0]);
if (!Number.isFinite(major) || major < 20) {
  fail(`Node.js 20 or newer is required (detected ${process.versions.node}). Download from https://nodejs.org/`);
}
console.log(`[MODX Setup] Node.js ${process.versions.node} OK.`);

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const nodeModulesPath = path.join(root, 'node_modules');
if (!fs.existsSync(nodeModulesPath)) {
  console.log('[MODX Setup] Installing dependencies (npm install)...');
  const install = spawnSync(npmCmd, ['install'], { cwd: root, stdio: 'inherit' });
  if (install.status !== 0) {
    fail('Dependency installation failed. Check your network connection and retry "npm install".');
  }
} else {
  console.log('[MODX Setup] Dependencies already installed.');
}

const envPath = path.join(root, '.env');
const envExamplePath = path.join(root, '.env.example');
if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('[MODX Setup] Created .env from .env.example (optional keys left blank).');
} else if (fs.existsSync(envPath)) {
  console.log('[MODX Setup] Found existing .env file (left untouched).');
}

// Parse key presence only — never log secret values
let envContent = '';
if (fs.existsSync(envPath)) {
  envContent = fs.readFileSync(envPath, 'utf8');
}
const hasKey = (name) => {
  const re = new RegExp(`^${name}=(.+)$`, 'm');
  const match = envContent.match(re);
  if (!match) return false;
  const val = match[1].trim().replace(/^["']|["']$/g, '');
  return val.length > 0 && !val.startsWith('MY_');
};

console.log('\n[MODX Setup] Optional integration status (values hidden):');
console.log(`  - Modrinth API v2 : Ready (no key required)`);
console.log(`  - CurseForge API  : ${hasKey('CURSEFORGE_API_KEY') ? 'Configured' : 'Not set (optional — set CURSEFORGE_API_KEY in .env)'}`);
console.log(`  - Gemini AI       : ${hasKey('GEMINI_API_KEY') ? 'Configured' : 'Not set (optional — set GEMINI_API_KEY in .env)'}`);
console.log(`  - GitHub Stats    : ${hasKey('GITHUB_REPO') ? 'Configured' : 'Not set (optional — set GITHUB_REPO=owner/repo in .env)'}`);
console.log(`  - Auth / Sync     : ${hasKey('VITE_FIREBASE_API_KEY') && hasKey('VITE_FIREBASE_PROJECT_ID') ? 'Env vars detected' : 'Guest local-first mode (no account required)'}`);

const shouldBuild = process.argv.includes('--build');
const shouldStart = process.argv.includes('--start');

if (shouldBuild) {
  console.log('\n[MODX Setup] Building frontend bundle...');
  const build = spawnSync(npmCmd, ['run', 'build'], { cwd: root, stdio: 'inherit' });
  if (build.status !== 0) fail('Build failed.');
}

if (shouldStart) {
  console.log('\n[MODX Setup] Starting MODX at http://localhost:3000 ...\n');
  const run = spawnSync(npmCmd, ['run', 'dev'], { cwd: root, stdio: 'inherit' });
  process.exit(run.status ?? 0);
}

console.log('\n[MODX Setup] Ready!');
console.log('  Start development server : npm run dev');
console.log('  Build & run production   : npm run build && NODE_ENV=production npm start');
console.log('  Open in your browser     : http://localhost:3000\n');
