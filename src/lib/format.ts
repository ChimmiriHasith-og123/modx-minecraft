export function formatDownloads(count: number): string {
  if (!Number.isFinite(count)) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count >= 10_000 ? 0 : 1)}K`;
  return String(Math.round(count));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatRelativeDate(iso?: string | null): string {
  if (!iso) return 'Unknown';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo ago`;
  return `${Math.floor(diffMonths / 12)}y ago`;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

export function isSafeExternalUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const POPULAR_MC_VERSIONS = [
  '1.21.4',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.1',
  '1.19.4',
  '1.19.2',
  '1.18.2',
  '1.16.5',
];

export const EXPLORE_CATEGORIES = [
  { id: 'all', label: 'All categories' },
  { id: 'optimization', label: 'Performance' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'magic', label: 'Magic' },
  { id: 'technology', label: 'Technology' },
  { id: 'worldgen', label: 'World generation' },
  { id: 'mobs', label: 'Creatures' },
  { id: 'equipment', label: 'Combat & Gear' },
  { id: 'storage', label: 'Storage' },
  { id: 'food', label: 'Food & Farming' },
  { id: 'decoration', label: 'Decoration' },
  { id: 'transportation', label: 'Transportation' },
  { id: 'utility', label: 'Utility' },
  { id: 'library', label: 'Libraries' },
  { id: 'social', label: 'Multiplayer' },
];

export const AI_PRESETS = [
  'Medieval fantasy',
  'Dragon adventure',
  'Magic and sorcery',
  'Industrial automation',
  'Space exploration',
  'Cozy farming',
  'Horror survival',
  'Ocean exploration',
  'Skyblock',
  'RPG progression',
  'Vanilla Plus',
  'Maximum performance',
  'Multiplayer adventure',
  'Custom',
];
