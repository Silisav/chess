/**
 * Draws the app icons from the Playful knight. Run `node scripts/icons.ts` after changing
 * them; the results in public/ are committed, so a normal build does not need this.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const knight = readFileSync('src/board/pieces/playful/wN.svg', 'utf8');
const inner = knight.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

/** `scale` is how much of the icon the piece fills. `round` is the corner radius. */
const icon = (
  scale: number,
  round: number,
) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<clipPath id="c"><rect width="512" height="512" rx="${round}"/></clipPath>
<g clip-path="url(#c)"><path fill="#5fb0a5" d="M0 0h512v512H0z"/><path fill="#e9f5ec" d="M0 0h256v256H0zM256 256h256v256H256z"/></g>
<svg x="${256 - 256 * scale}" y="${256 - 256 * scale}" width="${512 * scale}" height="${512 * scale}" viewBox="0 0 72 72">${inner}</svg>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(file: string, size: number, svg: string) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
  await page.screenshot({ path: `public/${file}`, omitBackground: true });
}

writeFileSync('public/icon.svg', icon(0.86, 96));
await png('icon-192.png', 192, icon(0.86, 96));
await png('icon-512.png', 512, icon(0.86, 96));
// Android and iOS cut their own shape out of these, so they fill the whole square.
await png('icon-maskable-512.png', 512, icon(0.66, 0));
await png('apple-touch-icon.png', 180, icon(0.8, 0));
await browser.close();
