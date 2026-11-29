// Shared helpers for the Playwright tests (PLAN.md Phase 5).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { E2eApi, E2eOptions, E2eResult, E2eScenario } from '../../src/web/e2e.ts';

declare global {
  interface Window {
    __qm?: E2eApi;
  }
}

export const ROOT = join(import.meta.dirname, '..', '..');
const REPLAYS = join(ROOT, 'tests', 'fixtures', 'replays');
const GOLDEN = join(ROOT, 'tests', 'fixtures', 'golden');

export const lines = (p: string): string[] => readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean);

export function scenarioNames(): string[] {
  return readdirSync(REPLAYS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
}

export function loadScenario(name: string): E2eScenario {
  const s = JSON.parse(readFileSync(join(REPLAYS, `${name}.json`), 'utf8')) as Partial<E2eScenario>;
  return { seed: s.seed ?? 0, startLevel: s.startLevel ?? null, frames: s.frames ?? null, events: s.events ?? [] };
}

export interface Golden {
  frames: string[];
  sounds: string[];
  end: { end: string; flips: number; vtime_end: number };
}

export function loadGolden(name: string): Golden {
  const dir = join(GOLDEN, name);
  return {
    frames: lines(join(dir, 'frames.txt')),
    sounds: lines(join(dir, 'sounds.txt')),
    end: JSON.parse(readFileSync(join(dir, 'end.json'), 'utf8')) as Golden['end'],
  };
}

/** The 400 title flips with no input (oracle title400 run). */
export function titleHashes(): Set<string> {
  return new Set(lines(join(ROOT, 'tests', 'fixtures', 'oracle', 'title400-frames.txt')).map((l) => l.split(' ')[2]));
}

/** sha1(RGB)[:16] of an all-black 640x480 frame. */
export const BLACK = createHash('sha1').update(new Uint8Array(640 * 480 * 3)).digest('hex').slice(0, 16);

/** Load the e2e build and wait until the gate is open (assets preloaded). */
export async function openIdle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => window.__qm?.state().phase === 'idle');
}

export async function runInPage(page: Page, s: E2eScenario, o: E2eOptions): Promise<E2eResult> {
  return page.evaluate(([sc, op]) => window.__qm!.runScenario(sc, op), [s, o] as const);
}
