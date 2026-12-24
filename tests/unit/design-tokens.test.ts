import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { describe, expect, it } from 'vitest';
import config from '../../tailwind.config';

// The design tokens are the one place colours are decided. These checks keep
// text readable (WCAG AA, 4.5:1) in both themes and keep the tokens in use.

const css = readFileSync(join('src', 'styles', 'tokens.css'), 'utf8');
const tokensOf = (block: string) =>
  Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
const [darkBlock, lightBlock] = css.split("[data-theme='light']");
const dark = tokensOf(darkBlock);
const themes = { dark, light: { ...dark, ...tokensOf(lightBlock) } };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const SURFACES = ['bg-page', 'bg-panel', 'bg-panel-2', 'bg-hover'];
const PAIRS: [string, string][] = [
  ...['text', 'text-muted', 'accent-text', 'danger-text', 'warn-text', 'info-text'].flatMap(
    (text) => SURFACES.map((surface): [string, string] => [text, surface]),
  ),
  ['on-accent', 'accent'],
  ['on-danger', 'danger'],
  ['danger-text', 'danger-bg'],
  ['warn-text', 'warn-bg'],
];

describe.each(Object.entries(themes))('%s theme', (_name, tokens) => {
  it.each(PAIRS)('%s is readable on %s', (text, surface) => {
    expect(tokens[text], `--${text}`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(tokens[surface], `--${surface}`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(tokens[text], tokens[surface])).toBeGreaterThanOrEqual(4.5);
  });

  it('shows the focus outline on every surface', () => {
    for (const surface of SURFACES)
      expect(contrast(tokens['accent-text'], tokens[surface])).toBeGreaterThanOrEqual(3);
  });
});

it('token colours work with an opacity, and stay plain without one', async () => {
  const { css: out } = await postcss([
    tailwindcss({ ...config, content: [{ raw: 'bg-page bg-page/95 border-line/50 border' }] }),
  ]).process('@tailwind utilities; @tailwind base;', { from: undefined });
  expect(out).toMatch(/\.bg-page\s*{[^}]*background-color: var\(--bg-page\)/);
  expect(out).toMatch(/\.bg-page\\\/95\s*{\s*background-color: color-mix\(.*var\(--bg-page\)/);
  expect(out).toMatch(/\.border-line\\\/50\s*{\s*border-color: color-mix\(/);
  // A bare `border` must not fall back to Tailwind's light grey.
  expect(out).toMatch(/border-color: var\(--border\)/);
});

it('components take text colours from the tokens and never go below 12px', () => {
  const offenders = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx') && !f.includes('theme-gallery'))
    .flatMap((f) =>
      [
        ...readFileSync(join('src', f), 'utf8').matchAll(
          /\btext-\[(?:#[0-9a-fA-F]{3,8}|(?:[0-9]|1[01])(?:\.\d+)?px)\]/g,
        ),
      ].map((m) => `${f}: ${m[0]}`),
    );
  expect(offenders).toEqual([]);
});
