// ÆON v5 — Procedural favicon generator (MASTER_PROMPT_v5.md §4528:
// "Procedural SVG generated at build time from the palette"). Builds a
// hexagonal CYAN shard on a VOID background with a subtle glow filter,
// 64x64 viewBox, and writes it to client/public/favicon.svg.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE } from '../shared/src/palette.js';

/** Hexagon vertices (pointy-top) centered at (cx, cy) with radius r. */
function hexPoints(cx: number, cy: number, r: number): string {
  const points: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return points.join(' ');
}

function buildFaviconSvg(): string {
  const size = 64;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 24;
  const innerR = 14;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <title>ÆON.IO</title>
  <defs>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="2.5" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <rect x="0" y="0" width="${size}" height="${size}" fill="${PALETTE.VOID}" />
  <polygon
    points="${hexPoints(cx, cy, outerR)}"
    fill="none"
    stroke="${PALETTE.CYAN}"
    stroke-width="2.5"
    stroke-linejoin="round"
    filter="url(#glow)"
  />
  <polygon
    points="${hexPoints(cx, cy, innerR)}"
    fill="${PALETTE.CYAN}"
    fill-opacity="0.35"
    stroke="${PALETTE.CYAN}"
    stroke-width="1"
    stroke-linejoin="round"
  />
</svg>
`;
}

function main(): void {
  const here = fileURLToPath(import.meta.url);
  const outPath = fileURLToPath(new URL('../client/public/favicon.svg', `file://${here}`));
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buildFaviconSvg(), 'utf8');
  process.stdout.write(`gen-favicon: wrote ${outPath}\n`);
}

main();
