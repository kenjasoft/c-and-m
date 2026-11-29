import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

// QM_ROOT: set by tools/golden/run.sh, whose bundled scripts live outside the repo.
export const ROOT = process.env.QM_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONTENT = join(ROOT, 'public', 'content');

export function fixture<T = any>(name: string): T {
  return JSON.parse(readFileSync(join(ROOT, 'tests', 'fixtures', 'oracle', name), 'utf8')) as T;
}

export function contentBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join(CONTENT, name)));
}

export function sha1(data: Uint8Array): string {
  return createHash('sha1').update(data).digest('hex');
}
