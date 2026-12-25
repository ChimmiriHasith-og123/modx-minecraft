import type { Modpack } from '../../packages/core/schemas.ts';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates a crisp downloadable PNG Presentation Card for a modpack using real metadata only.
 */
export async function generatePresentationCardBlob(
  pack: Modpack,
  accentHex = '#38D996'
): Promise<{ blob: Blob; fileName: string }> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0D1012');
  grad.addColorStop(1, '#161D20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle voxel accent grid on right side
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let x = 680; x < width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(680, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Soft accent glow corner
  const radial = ctx.createRadialGradient(1040, 120, 20, 1040, 120, 380);
  radial.addColorStop(0, `${accentHex}28`);
  radial.addColorStop(1, 'transparent');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Brand mark
  ctx.fillStyle = accentHex;
  roundRect(ctx, 72, 68, 44, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#07140E';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('X', 86, 98);
  ctx.fillStyle = '#F0F4F3';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('MODX', 132, 99);

  // Pack title
  ctx.fillStyle = '#F0F4F3';
  ctx.font = '700 54px system-ui, -apple-system, sans-serif';
  const title = pack.name.length > 28 ? `${pack.name.slice(0, 27)}…` : pack.name;
  ctx.fillText(title, 72, 224);

  // Description
  ctx.fillStyle = '#9AA7AD';
  ctx.font = '400 24px system-ui, -apple-system, sans-serif';
  const desc = (pack.description || `Curated Minecraft ${pack.minecraftVersion} (${pack.loader}) modpack built with MODX.`).slice(0, 110);
  ctx.fillText(desc.slice(0, 62), 72, 276);
  if (desc.length > 62) ctx.fillText(desc.slice(62), 72, 310);

  // Real category counts
  const enabledMods = pack.mods.filter((m) => m.enabled);
  const catCounts = new Map<string, number>();
  for (const m of enabledMods) {
    for (const c of m.categories.slice(0, 2)) {
      catCounts.set(c, (catCounts.get(c) ?? 0) + 1);
    }
  }
  const topCats = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name]) => name);

  // Stat blocks
  const stats = [
    ['Minecraft', pack.minecraftVersion],
    ['Loader', pack.loader.toUpperCase()],
    ['Enabled Mods', String(enabledMods.length)],
    ['Target RAM', `${(pack.hardwareProfile.allocatedRamMB / 1024).toFixed(1)} GB`],
  ];
  stats.forEach(([label, val], i) => {
    const x = 72 + i * 265;
    const y = 390;
    ctx.fillStyle = 'rgba(23,28,32,0.92)';
    ctx.strokeStyle = '#293138';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, 240, 112, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8A99A0';
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), x + 22, y + 40);

    ctx.fillStyle = i === 1 ? accentHex : '#F0F4F3';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(val, x + 22, y + 84);
  });

  // Footer
  ctx.fillStyle = '#68777F';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  const catLine = topCats.length ? `Categories: ${topCats.join(' · ')}` : 'Built with MODX — Minecraft modding. Without limits.';
  ctx.fillText(catLine, 72, 560);
  ctx.fillText('modx.app', width - 160, 560);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG generation failed.'))), 'image/png');
  });
  const slug = pack.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modpack';
  return { blob, fileName: `${slug}-presentation-card.png` };
}
