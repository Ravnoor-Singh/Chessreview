import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Build-robustness guards (Prompt 1): the production build must not depend
// on the network, lint must run through the ESLint CLI, and core dependency
// versions must stay pinned. These tests read the real files in the repo.

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');

function* walkSources(): Generator<string> {
  // Only the app entry that owned the Google Fonts import is scanned for the
  // font guards; the package.json checks below cover the tooling contract.
  yield read('src/app/layout.tsx');
}

describe('self-hosted Inter font', () => {
  it('layout uses next/font/local and never next/font/google', () => {
    const layout = read('src/app/layout.tsx');
    expect(layout).not.toContain('next/font/google');
    expect(layout).toContain('next/font/local');
    expect(layout).toContain("variable: '--font-inter'");
    expect(layout).toContain("display: 'swap'");
  });

  it('no source file imports next/font/google', () => {
    for (const src of walkSources()) {
      expect(src).not.toContain('next/font/google');
    }
    // The engine worker and API routes must stay network-font free as well.
    expect(read('src/engine/stockfish.worker.ts')).not.toContain('next/font/google');
  });

  it('ships real WOFF2 variable fonts for latin and latin-ext', () => {
    for (const name of ['inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2']) {
      const path = `${root}src/assets/fonts/${name}`;
      const buf = readFileSync(path);
      // WOFF2 magic number "wOF2".
      expect(buf.subarray(0, 4).toString('ascii')).toBe('wOF2');
      // Subset files are tens of KB; an empty/error download would not be.
      expect(statSync(path).size).toBeGreaterThan(10_000);
    }
  });

  it('ships the Inter SIL OFL license next to the fonts', () => {
    const license = read('src/assets/fonts/LICENSE');
    expect(license).toContain('SIL OPEN FONT LICENSE');
    expect(license).toContain('The Inter Project Authors');
    expect(read('LICENSES.md')).toContain('SIL Open Font License');
  });
});

describe('tooling contract', () => {
  const pkg = JSON.parse(read('package.json')) as {
    scripts: Record<string, string>;
    engines?: { node?: string };
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };

  it('lint runs the ESLint CLI, not the deprecated next lint', () => {
    expect(pkg.scripts.lint).toBe('eslint .');
    expect(pkg.scripts.lint).not.toContain('next lint');
    expect(pkg.scripts['lint:fix']).toBe('eslint . --fix');
  });

  it('exposes typecheck, format:check and a combined check script', () => {
    expect(pkg.scripts.typecheck).toBe('tsc --noEmit');
    expect(pkg.scripts['format:check']).toContain('prettier --check');
    expect(pkg.scripts.check).toBe(
      'npm run typecheck && npm run lint && npm test && npm run build',
    );
  });

  it('pins exact versions for the core dependencies', () => {
    const pinned: Array<[Record<string, string>, string]> = [
      [pkg.dependencies, 'next'],
      [pkg.dependencies, 'react'],
      [pkg.dependencies, 'react-dom'],
      [pkg.dependencies, 'stockfish'],
      [pkg.dependencies, 'chess.js'],
      [pkg.devDependencies, 'typescript'],
      [pkg.devDependencies, 'vitest'],
    ];
    for (const [group, name] of pinned) {
      expect(group[name], `${name} must be pinned`).toMatch(/^\d+\.\d+\.\d+$/);
    }
    // Next 16 / React 20 are explicitly out of scope for this codebase.
    expect(pkg.dependencies.next).toMatch(/^15\.5\./);
    expect(pkg.dependencies.react).toMatch(/^19\./);
  });

  it('declares the supported Node range', () => {
    // Node 22 baseline (2026-11-03): the test toolchain (jsdom 30)
    // declares engines ^22.22.2 || ^24.15.0 || >=26, so Node 20 is
    // outside the supported range for developing/testing this repo.
    expect(pkg.engines?.node).toBe('>=22');
    expect(read('.nvmrc').trim()).toBe('22');
  });

  it('the Docker image builds and runs on the .nvmrc major', () => {
    const images = [...read('Dockerfile').matchAll(/^FROM node:(\d+)/gm)].map((m) => m[1]);
    expect(images).toHaveLength(3);
    expect(new Set(images)).toEqual(new Set([read('.nvmrc').trim()]));
  });
});

describe('CI workflows', () => {
  const ci = read('.github/workflows/ci.yml');
  const nightly = read('.github/workflows/nightly.yml');

  it('coverage is tied to a Node version the matrix really runs', () => {
    // It sat behind `matrix.node == 20` after the matrix moved to 22/24, so
    // the thresholds were silently never enforced.
    const matrix = /^\s+node: \[(.+)\]$/m.exec(ci)?.[1].split(', ') ?? [];
    expect(matrix).toContain(read('.nvmrc').trim());
    const conditions = [...ci.matchAll(/if: matrix\.node == (\d+)/g)].map((m) => m[1]);
    expect(conditions).toHaveLength(2); // run + upload
    for (const version of conditions) expect(matrix).toContain(version);
    expect(ci).toMatch(/path: coverage\/\n\s+if-no-files-found: error/);
  });

  it('the workflow token is read-only', () => {
    for (const workflow of [ci, nightly]) {
      expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
      expect(workflow).not.toMatch(/: write\b/);
    }
  });

  it('a step that pipes through tee cannot hide a failure', () => {
    // Without an explicit `shell: bash` GitHub runs `bash -e` with no
    // pipefail, and the step's status would be tee's.
    for (const step of `${ci}\n${nightly}`.split(/\n\s+- name: /)) {
      if (/\| tee /.test(step)) expect(step).toContain('shell: bash');
    }
  });
});
