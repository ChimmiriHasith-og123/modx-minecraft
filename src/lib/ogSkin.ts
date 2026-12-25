/**
 * Authentic 64x64 Minecraft Java Edition skin texture generator for OG (Developer Edition).
 * Uses standard Steve/classic 64x64 UV layout (base + outer hat/jacket overlay).
 * Note: Floating detached crown geometry cannot be represented in vanilla 64x64 textures;
 * this texture places a wearable flat crown band on the outer hat layer and notes the distinction clearly.
 */

export const OG_SKIN_SIZE = 64;

type RGBA = [number, number, number, number];

function hexToRgba(hex: string, a = 255): RGBA {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, a];
}

const PAL = {
  purple: hexToRgba('#A56AEF'),
  purpleHi: hexToRgba('#C69AF9'),
  purpleDeep: hexToRgba('#7944BC'),
  face: hexToRgba('#30213E'),
  faceDeep: hexToRgba('#23172E'),
  hoodie: hexToRgba('#27232F'),
  hoodieHi: hexToRgba('#383145'),
  hoodieTrim: hexToRgba('#5D3D88'),
  gold: hexToRgba('#F6CA66'),
  goldDeep: hexToRgba('#D9A63B'),
  eye: hexToRgba('#FFE2A0'),
  lavender: hexToRgba('#E8D5FF'),
  band: hexToRgba('#1E1927'),
  transparent: [0, 0, 0, 0] as RGBA,
};

function setPx(buf: Uint8ClampedArray, x: number, y: number, c: RGBA) {
  if (x < 0 || x >= OG_SKIN_SIZE || y < 0 || y >= OG_SKIN_SIZE) return;
  const idx = (y * OG_SKIN_SIZE + x) * 4;
  buf[idx] = c[0];
  buf[idx + 1] = c[1];
  buf[idx + 2] = c[2];
  buf[idx + 3] = c[3];
}

function fillRect(buf: Uint8ClampedArray, x: number, y: number, w: number, h: number, c: RGBA) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      setPx(buf, x + dx, y + dy, c);
    }
  }
}

/**
 * Generates raw RGBA pixel buffer (64*64*4 = 16384 bytes).
 * Pure function so it can be unit-tested in Node without DOM Canvas.
 */
export function buildOgSkinRgba(): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(OG_SKIN_SIZE * OG_SKIN_SIZE * 4);

  // ---- HEAD BASE (0..32, 0..16) ----
  // Top (8..16, 0..8)
  fillRect(buf, 8, 0, 8, 8, PAL.purple);
  fillRect(buf, 9, 1, 6, 4, PAL.purpleHi);
  // Bottom (16..24, 0..8)
  fillRect(buf, 16, 0, 8, 8, PAL.purpleDeep);
  // Right (0..8, 8..16)
  fillRect(buf, 0, 8, 8, 8, PAL.purple);
  // Front (8..16, 8..16) — Dark shadowed face + golden pill eyes + friendly smile
  fillRect(buf, 8, 8, 8, 8, PAL.face);
  // Hair bangs on forehead
  fillRect(buf, 8, 8, 8, 2, PAL.purple);
  setPx(buf, 9, 10, PAL.purple);
  setPx(buf, 12, 10, PAL.purple);
  setPx(buf, 14, 10, PAL.purple);
  // Glowing golden eyes
  setPx(buf, 10, 12, PAL.eye);
  setPx(buf, 10, 13, PAL.eye);
  setPx(buf, 13, 12, PAL.eye);
  setPx(buf, 13, 13, PAL.eye);
  // Subtle smile
  setPx(buf, 11, 14, PAL.purple);
  setPx(buf, 12, 14, PAL.purple);
  // Purple chin rim
  fillRect(buf, 8, 15, 8, 1, PAL.purpleDeep);
  // Left (16..24, 8..16)
  fillRect(buf, 16, 8, 8, 8, PAL.purple);
  // Back (24..32, 8..16)
  fillRect(buf, 24, 8, 8, 8, PAL.purple);
  fillRect(buf, 25, 9, 6, 4, PAL.purpleDeep);

  // ---- HEAD OVERLAY / HAT (32..64, 0..16): Headphones + flat wearable crown band ----
  // Top headband across X (40..48, 0..8)
  fillRect(buf, 40, 3, 8, 2, PAL.band);
  // Crown band on front top edge
  fillRect(buf, 40, 8, 8, 1, PAL.goldDeep);
  setPx(buf, 41, 7, PAL.gold);
  setPx(buf, 43, 7, PAL.gold);
  setPx(buf, 44, 7, PAL.purple); // tiny purple gem
  setPx(buf, 46, 7, PAL.gold);
  // Right earcup (32..40, 8..16)
  fillRect(buf, 34, 10, 4, 5, PAL.purpleDeep);
  fillRect(buf, 35, 11, 2, 3, PAL.purpleHi);
  fillRect(buf, 35, 8, 2, 2, PAL.band);
  // Left earcup (48..56, 8..16)
  fillRect(buf, 50, 10, 4, 5, PAL.purpleDeep);
  fillRect(buf, 51, 11, 2, 3, PAL.purpleHi);
  fillRect(buf, 51, 8, 2, 2, PAL.band);
  // Mic boom tip onto front cheek
  setPx(buf, 46, 14, PAL.purpleHi);
  setPx(buf, 47, 13, PAL.purpleDeep);

  // ---- TORSO BASE (16..40, 16..32): Charcoal hoodie with "OG" lettering ----
  fillRect(buf, 20, 16, 8, 4, PAL.hoodie); // Top
  fillRect(buf, 28, 16, 8, 4, PAL.hoodie); // Bottom
  fillRect(buf, 16, 20, 4, 12, PAL.hoodie); // Right
  fillRect(buf, 20, 20, 8, 12, PAL.hoodie); // Front
  fillRect(buf, 28, 20, 4, 12, PAL.hoodie); // Left
  fillRect(buf, 32, 20, 8, 12, PAL.hoodie); // Back
  // Trim & drawstrings
  fillRect(buf, 22, 20, 4, 1, PAL.hoodieTrim);
  setPx(buf, 22, 21, PAL.lavender);
  setPx(buf, 25, 21, PAL.lavender);
  // Pixel "O" (left side of chest)
  setPx(buf, 21, 23, PAL.lavender);
  setPx(buf, 22, 23, PAL.lavender);
  setPx(buf, 23, 23, PAL.lavender);
  setPx(buf, 21, 24, PAL.lavender);
  setPx(buf, 23, 24, PAL.lavender);
  setPx(buf, 21, 25, PAL.lavender);
  setPx(buf, 22, 25, PAL.lavender);
  setPx(buf, 23, 25, PAL.lavender);
  // Pixel "G" (right side of chest)
  setPx(buf, 24, 23, PAL.lavender);
  setPx(buf, 25, 23, PAL.lavender);
  setPx(buf, 26, 23, PAL.lavender);
  setPx(buf, 24, 24, PAL.lavender);
  setPx(buf, 24, 25, PAL.lavender);
  setPx(buf, 25, 25, PAL.lavender);
  setPx(buf, 26, 25, PAL.lavender);
  setPx(buf, 26, 24, PAL.purpleHi);
  // Kangaroo pocket
  fillRect(buf, 21, 28, 6, 3, PAL.hoodieHi);
  fillRect(buf, 21, 31, 6, 1, PAL.hoodieTrim);

  // ---- RIGHT ARM BASE (40..56, 16..32) ----
  fillRect(buf, 44, 16, 4, 4, PAL.hoodie);
  fillRect(buf, 48, 16, 4, 4, PAL.purple);
  fillRect(buf, 40, 20, 16, 9, PAL.hoodie);
  fillRect(buf, 40, 29, 16, 3, PAL.purple); // Purple hands

  // ---- LEFT ARM BASE (32..48, 48..64) ----
  fillRect(buf, 36, 48, 4, 4, PAL.hoodie);
  fillRect(buf, 40, 48, 4, 4, PAL.purple);
  fillRect(buf, 32, 52, 16, 9, PAL.hoodie);
  fillRect(buf, 32, 61, 16, 3, PAL.purple);

  // ---- RIGHT LEG BASE (0..16, 16..32) ----
  fillRect(buf, 4, 16, 4, 4, PAL.hoodie);
  fillRect(buf, 8, 16, 4, 4, PAL.purpleDeep);
  fillRect(buf, 0, 20, 16, 9, PAL.hoodie);
  fillRect(buf, 0, 29, 16, 3, PAL.purple); // Purple shoes

  // ---- LEFT LEG BASE (16..32, 48..64) ----
  fillRect(buf, 20, 48, 4, 4, PAL.hoodie);
  fillRect(buf, 24, 48, 4, 4, PAL.purpleDeep);
  fillRect(buf, 16, 52, 16, 9, PAL.hoodie);
  fillRect(buf, 16, 61, 16, 3, PAL.purple);

  return buf;
}

export function renderOgSkinToCanvas(canvas: HTMLCanvasElement, scale = 1): void {
  canvas.width = OG_SKIN_SIZE * scale;
  canvas.height = OG_SKIN_SIZE * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const temp = document.createElement('canvas');
  temp.width = OG_SKIN_SIZE;
  temp.height = OG_SKIN_SIZE;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  const rgba = buildOgSkinRgba();
  const imgData = new ImageData(new Uint8ClampedArray(rgba), OG_SKIN_SIZE, OG_SKIN_SIZE);
  tctx.putImageData(imgData, 0, 0);

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(temp, 0, 0, canvas.width, canvas.height);
}

export function downloadOgSkinPng(fileName = 'og-developer-edition-skin-64x64.png'): void {
  const canvas = document.createElement('canvas');
  renderOgSkinToCanvas(canvas, 1);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

export function downloadSvgElement(svg: SVGSVGElement | null, fileName = 'og-mascot.svg'): boolean {
  if (!svg) return false;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
