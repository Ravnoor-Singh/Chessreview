import type { Config } from 'tailwindcss';

/**
 * A token colour. With an opacity (`bg-page/95`) it is mixed with
 * transparent; without one it stays a plain variable, which older browsers
 * also understand. (A bare 'var(...)' string would drop the opacity classes.)
 */
const token = (name: string) =>
  (({ opacityValue }: { opacityValue?: string }) =>
    opacityValue === undefined || opacityValue.startsWith('var(')
      ? `var(--${name})`
      : `color-mix(in srgb, var(--${name}) calc(${opacityValue} * 100%), transparent)`) as unknown as string;

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        page: token('bg-page'),
        panel: token('bg-panel'),
        panel2: token('bg-panel-2'),
        hover: token('bg-hover'),
        line: token('border'),
        edge: token('border-strong'),
        ink: token('text'),
        muted: token('text-muted'),
        accent: token('accent'),
        accentdark: token('accent-shadow'),
        onaccent: token('on-accent'),
        danger: token('danger'),
        ondanger: token('on-danger'),
        dangerbg: token('danger-bg'),
        warn: token('warn-text'),
        warnbg: token('warn-bg'),
        info: token('info-text'),
        boardlight: 'var(--board-light)',
        boarddark: 'var(--board-dark)',
      },
      // Coloured text needs a darker/lighter shade than a coloured surface.
      textColor: { accent: token('accent-text'), danger: token('danger-text') },
      // Lines that mark a choice or the focus need the same shades.
      borderColor: { DEFAULT: 'var(--border)', accent: token('accent-text') },
      ringColor: { accent: token('accent-text') },
      // The raised edge of a primary button.
      boxShadow: { key: '0 3px 0 var(--accent-shadow)', dangerkey: '0 3px 0 var(--danger-shadow)' },
      borderRadius: { base: 'var(--radius)' },
      fontFamily: {
        sans: ['Inter', 'Noto Sans', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
