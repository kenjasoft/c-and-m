// The real page (PLAN.md Phase 5 "Page", "Gate and quit", "Runner", "Input"):
// layout, the click-to-play gate, the rAF loop on the virtual clock, Esc quit
// to a black canvas with the hint, and relaunch with a full reset.
import { expect, test, type Page } from '@playwright/test';
import type { E2eScenario } from '../../src/web/e2e.ts';
import { BLACK, openIdle, titleHashes } from './helpers.ts';

const state = (page: Page) => page.evaluate(() => window.__qm!.state());
const canvasHash = (page: Page) => page.evaluate(() => window.__qm!.canvasHash());

test('page layout', async ({ page }) => {
  await openIdle(page);
  const canvas = page.locator('#screen');
  const hint = page.locator('#hint');
  expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([640, 480]);
  const box = (await canvas.boundingBox())!;
  expect([box.width, box.height]).toEqual([640, 480]);
  const vp = page.viewportSize()!;
  expect(box.x).toBe((vp.width - 640) / 2);
  expect(box.y).toBe((vp.height - 480) / 2);
  const css = await canvas.evaluate((c) => {
    const s = getComputedStyle(c);
    return [s.imageRendering, s.cursor];
  });
  expect(css).toEqual(['pixelated', 'none']);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('click to play');
  const hb = (await hint.boundingBox())!;
  expect(hb.y).toBeGreaterThanOrEqual(box.y + box.height); // below, outside the canvas
});

test('gate, title on the real loop, Esc quit, relaunch', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const title = titleHashes();
  await openIdle(page);
  expect(await canvasHash(page)).toBe(BLACK);

  // Keys before the gate do nothing but start the game; a click starts it here.
  await page.locator('#screen').click();
  await page.waitForFunction(() => window.__qm!.state().phase === 'running' && window.__qm!.state().flips >= 30);
  await expect(page.locator('#hint')).toBeHidden();
  const h1 = await canvasHash(page);
  expect(title.has(h1), `canvas ${h1} is a title frame`).toBe(true);

  // Esc is discarded until title frame 240, then quits (Esc on the title).
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__qm!.state().flips >= 300);
  expect((await state(page)).phase).toBe('running');
  const h2 = await canvasHash(page);
  expect(title.has(h2), `canvas ${h2} is a title frame`).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__qm!.state().phase === 'idle');
  expect(await canvasHash(page)).toBe(BLACK);
  await expect(page.locator('#hint')).toBeVisible();

  // Any key relaunches from a full reset: the title starts again from flip 0.
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__qm!.state().phase === 'running');
  const s = await state(page);
  expect(s.flips).toBeLessThan(100);
  await page.waitForFunction(() => window.__qm!.state().flips >= 10);
  const h3 = await canvasHash(page);
  expect(title.has(h3), `canvas ${h3} is a title frame`).toBe(true);
  expect(errors).toEqual([]);
});

test('virtual time follows real time at 62.5 flips per second', async ({ page }) => {
  await openIdle(page);
  await page.locator('#screen').click();
  await page.waitForFunction(() => window.__qm!.state().phase === 'running');
  const a = await state(page);
  const t0 = Date.now();
  await page.waitForTimeout(2000);
  const b = await state(page);
  const rate = ((b.flips - a.flips) * 1000) / (Date.now() - t0);
  expect(rate).toBeGreaterThan(55);
  expect(rate).toBeLessThan(66);
});

test('?record=1: a live session replays flip for flip from its download', async ({ page }) => {
  await page.goto('/?record=1');
  await page.waitForFunction(() => window.__qm?.state().phase === 'idle');
  await page.locator('#screen').click();
  const flipsAtLeast = (n: number) => page.waitForFunction((m) => window.__qm!.state().flips >= m, n);
  await flipsAtLeast(260); // keys are discarded until title frame 240
  const kb = page.keyboard;
  await kb.press('ArrowDown');
  await kb.press('ArrowUp');
  await kb.press('Enter'); // start: the intro cutscenes
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(150);
    await kb.press(i % 2 ? 'Space' : 'Enter');
  }
  await page.waitForTimeout(300);
  await kb.down('ArrowRight');
  await page.waitForTimeout(400);
  await kb.press('KeyZ');
  await page.waitForTimeout(300);
  await kb.down('Space');
  await page.waitForTimeout(250);
  await kb.up('Space');
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // focus loss: KEYUP for ArrowRight
  await page.waitForTimeout(300);
  await kb.up('ArrowRight');
  await kb.press('KeyP'); // pause
  await page.waitForTimeout(200);
  await kb.press('KeyP');
  await page.waitForTimeout(200);
  await kb.press('Escape'); // game → title
  await page.waitForTimeout(500);
  const download = page.waitForEvent('download');
  await kb.press('Escape'); // title → quit: the recording downloads
  await page.waitForFunction(() => window.__qm!.state().phase === 'idle');
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^qm-replay-\d{8}-\d{6}\.json$/);
  const text = await (await d.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  const rec = JSON.parse(text) as E2eScenario;
  expect(rec.events.length).toBeGreaterThan(20);
  const live = await page.evaluate(() => window.__qm!.liveSums());
  const replay = await page.evaluate((s) => window.__qm!.runScenario(s, { capture: [], sums: true }), rec);
  expect(replay.end).toBe('returned'); // Esc on the title returns from main()
  expect(replay.sums.length).toBe(live.length);
  expect(replay.sums).toEqual(live);
});

test('?record=1: dense input in a level still replays flip for flip', async ({ page }) => {
  // Many key changes at random real times in a level. (Synthetic keys carry the
  // dispatch time; the case of an OS time from before the frame started is
  // tested on the live loop in Node: tests/unit/web.test.ts.)
  await page.goto('/?record=1&lvl=2&seed=7');
  await page.waitForFunction(() => window.__qm?.state().phase === 'idle');
  await page.locator('#screen').click();
  await page.waitForFunction(() => window.__qm!.state().flips >= 260);
  const kb = page.keyboard;
  await kb.press('Enter'); // start (the start-level hook skips to level 2 after the intro)
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(120);
    await kb.press('Enter');
  }
  let x = 12345;
  const rnd = (n: number) => ((x = (x * 1103515245 + 12345) % 2147483648) % n);
  const keys = ['ArrowRight', 'ArrowLeft', 'KeyZ'];
  const down = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const k = keys[rnd(keys.length)];
    if (down.has(k)) { await kb.up(k); down.delete(k); } else { await kb.down(k); down.add(k); }
    await page.waitForTimeout(rnd(30));
  }
  for (const k of down) await kb.up(k);
  await kb.press('Escape'); // game → title
  await page.waitForTimeout(500);
  const download = page.waitForEvent('download');
  await kb.press('Escape');
  await page.waitForFunction(() => window.__qm!.state().phase === 'idle');
  const text = await (await (await download).createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  const rec = JSON.parse(text) as E2eScenario;
  expect(rec.events.length).toBeGreaterThan(400);
  const live = await page.evaluate(() => window.__qm!.liveSums());
  const replay = await page.evaluate((s) => window.__qm!.runScenario(s, { capture: [], sums: true }), rec);
  expect(replay.end).toBe('returned');
  const first = replay.sums.findIndex((v, i) => v !== live[i]);
  expect(first, `first differing flip of ${live.length}`).toBe(-1);
  expect(replay.sums.length).toBe(live.length);
});
