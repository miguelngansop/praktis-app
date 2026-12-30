// Turns diagram.html into diagram.gif: freezes the 2.4 s loop on 48 frames (20 fps), then encodes them.
//   npm i --no-save playwright-core && node docs/architecture/capture.mjs [scale]
// Needs Google Chrome and ffmpeg. Fonts are loaded from Google Fonts.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const scale = Number(process.argv[2] ?? 1.5);
const FPS = 20;
const FRAMES = 48;
const frames = mkdtempSync(join(tmpdir(), 'praktis-diagram-'));

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({
  viewport: { width: 1200, height: 1845 },
  deviceScaleFactor: scale,
});
await page.goto(pathToFileURL(join(here, 'diagram.html')).href);
await page.waitForFunction('window.READY === true');
for (let i = 0; i < FRAMES; i++) {
  await page.evaluate((t) => window.seek(t), i / FPS);
  await page.screenshot({ path: join(frames, `f${String(i).padStart(3, '0')}.png`) });
}
await browser.close();

const input = [
  '-y',
  '-loglevel',
  'error',
  '-framerate',
  String(FPS),
  '-i',
  join(frames, 'f%03d.png'),
];
const palette = join(frames, 'palette.png');
execFileSync('ffmpeg', [...input, '-vf', 'palettegen=stats_mode=full', palette]);
execFileSync('ffmpeg', [
  ...input,
  '-i',
  palette,
  '-lavfi',
  'paletteuse=dither=none:diff_mode=rectangle',
  '-loop',
  '0',
  join(here, 'diagram.gif'),
]);
rmSync(frames, { recursive: true });
