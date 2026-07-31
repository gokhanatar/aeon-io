// ÆON v5 — Marketing asset generator (MASTER_PROMPT_v5.md §4519-4546:
// "AUTO-GENERATED MARKETING ASSETS"). Produces two SVG assets from pure
// string templates using PALETTE as the only color source of truth:
//
//   1. client/public/og-image.svg   — 1200x630 social share card
//   2. marketing/victory-card-template.svg — 1080x1080 share-card template
//      with {PLAYER}/{SCORE}/{DATE} tokens for client-side text
//      substitution (documented inline; these are template data tokens,
//      not code placeholders — the client's share feature does a plain
//      string .replace() on them before rasterizing/downloading).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE } from '../shared/src/palette.js';

interface Mote {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** Deterministic decorative mote scatter (no RNG import needed — this is
 *  pure presentation, not simulation state, so a fixed small hand-picked
 *  set keeps the generator dependency-free and reproducible byte-for-byte
 *  across runs). */
const OG_MOTES: readonly Mote[] = [
  { x: 120, y: 90, r: 4 },
  { x: 1080, y: 120, r: 5 },
  { x: 980, y: 520, r: 3 },
  { x: 160, y: 540, r: 6 },
  { x: 60, y: 320, r: 3 },
  { x: 1140, y: 380, r: 4 },
  { x: 620, y: 60, r: 3 },
  { x: 700, y: 580, r: 4 },
];

function buildOgImageSvg(): string {
  const width = 1200;
  const height = 630;
  const cx = width / 2;
  const cy = height / 2;

  const motes = OG_MOTES.map(
    (m) =>
      `  <circle cx="${m.x}" cy="${m.y}" r="${m.r}" fill="${PALETTE.AMBER}" fill-opacity="0.8" />`,
  ).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <title>ÆON.IO — Gather. Pulse. Outlast.</title>
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="45%" r="65%">
      <stop offset="0%" stop-color="${PALETTE.CYAN}" stop-opacity="0.12" />
      <stop offset="100%" stop-color="${PALETTE.VOID}" stop-opacity="0" />
    </radialGradient>
    <filter id="textGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="6" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" fill="${PALETTE.VOID}" />
  <rect x="0" y="0" width="${width}" height="${height}" fill="url(#bgGlow)" />
${motes}
  <circle cx="${cx}" cy="${cy}" r="210" fill="none" stroke="${PALETTE.CYAN}" stroke-width="2" stroke-opacity="0.35" />
  <circle cx="${cx}" cy="${cy}" r="260" fill="none" stroke="${PALETTE.CYAN}" stroke-width="1.5" stroke-opacity="0.18" />
  <text
    x="${cx}"
    y="${cy - 10}"
    text-anchor="middle"
    font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
    font-size="96"
    font-weight="700"
    fill="${PALETTE.CYAN}"
    filter="url(#textGlow)"
  >&AElig;ON.IO</text>
  <text
    x="${cx}"
    y="${cy + 62}"
    text-anchor="middle"
    font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
    font-size="34"
    font-weight="400"
    fill="${PALETTE.WHITE}"
  >Gather. Pulse. Outlast.</text>
</svg>
`;
}

function buildVictoryCardTemplateSvg(): string {
  const size = 1080;
  const cx = size / 2;
  const cy = size / 2;

  return `<!--
  ÆON.IO victory-card template.
  TEMPLATE SUBSTITUTION POINTS (client-side share feature):
    {PLAYER} — winning player's display name, plain string .replace()
    {SCORE}  — final ÆTHER/placement score, plain string .replace()
    {DATE}   — match end date, client-locale-formatted, plain string .replace()
  These are template data tokens substituted by the client before
  rasterizing/downloading the share image — not build-time code
  placeholders, and not left unresolved in any shipped output.
-->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <title>ÆON.IO — Victory</title>
  <defs>
    <radialGradient id="victoryGlow" cx="50%" cy="38%" r="70%">
      <stop offset="0%" stop-color="${PALETTE.VIOLET}" stop-opacity="0.18" />
      <stop offset="55%" stop-color="${PALETTE.CYAN}" stop-opacity="0.08" />
      <stop offset="100%" stop-color="${PALETTE.VOID}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="${size}" height="${size}" fill="${PALETTE.VOID}" />
  <rect x="0" y="0" width="${size}" height="${size}" fill="url(#victoryGlow)" />
  <circle cx="${cx}" cy="${cy - 60}" r="190" fill="none" stroke="${PALETTE.CYAN}" stroke-width="3" stroke-opacity="0.5" />
  <circle cx="${cx}" cy="${cy - 60}" r="240" fill="none" stroke="${PALETTE.VIOLET}" stroke-width="2" stroke-opacity="0.3" />
  <text
    x="${cx}"
    y="${cy - 220}"
    text-anchor="middle"
    font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
    font-size="56"
    font-weight="700"
    fill="${PALETTE.CYAN}"
  >&AElig;ON.IO</text>
  <text
    x="${cx}"
    y="${cy - 60}"
    text-anchor="middle"
    font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
    font-size="72"
    font-weight="800"
    fill="${PALETTE.WHITE}"
  >{PLAYER}</text>
  <text
    x="${cx}"
    y="${cy + 30}"
    text-anchor="middle"
    font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
    font-size="40"
    font-weight="500"
    fill="${PALETTE.AMBER}"
  >SCORE {SCORE}</text>
  <text
    x="${cx}"
    y="${cy + 280}"
    text-anchor="middle"
    font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
    font-size="26"
    font-weight="400"
    fill="${PALETTE.WHITE}"
    fill-opacity="0.7"
  >{DATE}</text>
</svg>
`;
}

function main(): void {
  const here = fileURLToPath(import.meta.url);

  const ogPath = fileURLToPath(new URL('../client/public/og-image.svg', `file://${here}`));
  mkdirSync(dirname(ogPath), { recursive: true });
  writeFileSync(ogPath, buildOgImageSvg(), 'utf8');

  const cardPath = fileURLToPath(
    new URL('../marketing/victory-card-template.svg', `file://${here}`),
  );
  mkdirSync(dirname(cardPath), { recursive: true });
  writeFileSync(cardPath, buildVictoryCardTemplateSvg(), 'utf8');

  process.stdout.write(`gen-marketing: wrote ${ogPath}\n`);
  process.stdout.write(`gen-marketing: wrote ${cardPath}\n`);
}

main();
