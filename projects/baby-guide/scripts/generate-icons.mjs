#!/usr/bin/env node
// Generates the PWA icons from a simple generic mark (a filled circle in a ring on a teal ground).
// The PNG files are committed: run this only when the mark or the brand colour changes.
//
//   node projects/baby-guide/scripts/generate-icons.mjs
//
// The two hex values below are an unavoidable exception to "no literal colours": an image
// and the web manifest cannot read CSS custom properties. Keep them in sync with
// --bg-brand and --bg-surface-app in src/styles/tokens.baby-guide.scss (light theme).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const GROUND = '#1f6a64';
const MARK = '#fbf7f2';
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

/** `safe` shrinks the mark so a maskable icon survives any platform crop (central 60%). */
function svg({ rounded, safe }) {
  const scale = safe ? 0.78 : 1;
  const radius = rounded ? 112 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="${GROUND}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="256" cy="256" r="150" fill="none" stroke="${MARK}" stroke-width="28" opacity="0.45"/>
    <circle cx="256" cy="256" r="84" fill="${MARK}"/>
  </g>
</svg>`;
}

const targets = [
  { file: 'icon-192.png', size: 192, rounded: true, safe: false },
  { file: 'icon-512.png', size: 512, rounded: true, safe: false },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, safe: true },
  // iOS applies its own mask and rejects transparency: full-bleed square.
  { file: 'apple-touch-icon.png', size: 180, rounded: false, safe: false },
];

for (const { file, size, rounded, safe } of targets) {
  const png = await sharp(Buffer.from(svg({ rounded, safe }))).resize(size, size).png().toBuffer();
  writeFileSync(join(outDir, file), png);
  console.log(`${file} (${size}x${size})`);
}
