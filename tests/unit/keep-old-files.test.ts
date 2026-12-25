import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let dist: string;

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'keep-old-files-'));
});
afterEach(() => rmSync(dist, { recursive: true, force: true }));

const served = (name: string) => join(dist, 'static/chunks', name);
const keepOldFiles = () =>
  execFileSync(process.execPath, ['scripts/keep-old-files.mjs', dist], { stdio: 'pipe' });

/** Like `next build`: everything except the cache folder is made anew. */
function build(id: string, files: Record<string, string>): void {
  rmSync(join(dist, 'static'), { recursive: true, force: true });
  mkdirSync(join(dist, 'static/chunks'), { recursive: true });
  writeFileSync(join(dist, 'BUILD_ID'), id);
  for (const [name, text] of Object.entries(files)) writeFileSync(served(name), text);
  keepOldFiles();
}

it('a release still serves the files of the releases before it', () => {
  build('one', { 'page-1.js': 'one', 'shared.js': 'one' });
  build('two', { 'page-2.js': 'two', 'shared.js': 'two' });
  build('three', { 'page-3.js': 'three' });
  expect(readFileSync(served('page-1.js'), 'utf8')).toBe('one');
  expect(readFileSync(served('page-2.js'), 'utf8')).toBe('two');
  // Of a file that several releases have, the newest is served.
  expect(readFileSync(served('shared.js'), 'utf8')).toBe('two');
});

it('never replaces a file of the current release', () => {
  build('one', { 'shared.js': 'one' });
  build('two', { 'shared.js': 'two' });
  expect(readFileSync(served('shared.js'), 'utf8')).toBe('two');
});

it('drops releases that are too old, also when it runs twice for one build', () => {
  for (let i = 0; i <= 10; i++) {
    build(`build-${i}`, { [`page-${i}.js`]: '' });
    keepOldFiles();
  }
  expect(existsSync(served('page-0.js'))).toBe(false);
  expect(existsSync(served('page-1.js'))).toBe(true);
});

it('is part of the production build', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
    scripts: Record<string, string>;
  };
  expect(pkg.scripts.build).toMatch(/next build && .*node scripts\/keep-old-files\.mjs/);
});
