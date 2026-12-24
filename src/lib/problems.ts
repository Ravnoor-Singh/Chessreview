import { useSettingsStore } from '@/store/settingsStore';

/**
 * Error reports. Error messages can contain a game, a name or an address, so
 * they are never sent: a report is a code from this closed list plus the
 * fields below, and the server refuses anything else. See docs/PRIVACY.md.
 */
export const PROBLEM_CODES = [
  'page/crash',
  'page/error',
  'engine/load',
  'engine/fallback',
  'engine/integrity',
  'engine/crash',
  'engine/analysis',
  'import/network',
  'vision/worker',
  'vision/not-found',
  'offline/register',
] as const;
export type ProblemCode = (typeof PROBLEM_CODES)[number];

/** An error class, such as TypeError. */
export const NAME_PATTERN = /^[A-Z][A-Za-z]{0,39}$/;
/** A place in our own published scripts: file:line:column. */
export const PLACE_PATTERN = /^[\w./()[\]%-]{1,100}\.js:\d{1,7}:\d{1,7}$/;
export const BROWSER_PATTERN = /^[A-Z][a-z]{1,9} \d{1,4}( mobile)?$/;
export const BUILD_PATTERN = /^[\w.-]{1,12}$/;

export const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || 'local';

/** Name and major version only; the full user agent would help to recognise a person. */
export function browserName(userAgent = navigator.userAgent): string | undefined {
  const [, name, version] =
    /(Edg|OPR|Firefox|Chrome)\w*\/(\d+)/.exec(userAgent) ??
    /(Version)\/(\d+).*Safari/.exec(userAgent) ??
    [];
  if (!name) return undefined;
  const known = { Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[name] ?? name;
  return `${known} ${version}${/Mobi/.test(userAgent) ? ' mobile' : ''}`;
}

/** The browser itself asks not to be tracked. */
export function reportsBlockedByBrowser(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1';
}

const seen = new Set<string>();

/** What went wrong since the page was loaded, for the details a person can copy. */
export const recentProblems = (): string[] => [...seen];

function placeOf(error: Error): string | undefined {
  const place = /\/_next\/static\/chunks\/(\S+?\.js:\d+:\d+)/.exec(error.stack ?? '')?.[1];
  return place && PLACE_PATTERN.test(place) ? place : undefined;
}

export function reportProblem(code: ProblemCode, error?: unknown): void {
  const known = error instanceof Error ? error : undefined;
  const name = known && NAME_PATTERN.test(known.name) ? known.name : undefined;
  const at = known && placeOf(known);
  const entry = [code, name, at].filter(Boolean).join(' ');
  if (seen.has(entry)) return;
  seen.add(entry);
  if (process.env.NODE_ENV === 'development' || seen.size > 10) return;
  if (!useSettingsStore.getState().settings.errorReports || reportsBlockedByBrowser()) return;
  const report = { code, name, at, browser: browserName(), build: BUILD_ID };
  navigator.sendBeacon?.('/api/problems', JSON.stringify(report));
}

/** Errors nobody caught. Not cancelled work, and not browser extensions: they have no place in our files. */
export function reportUncaughtErrors(): () => void {
  const report = (error: unknown) => {
    if (!(error instanceof Error) || error.name === 'AbortError') return;
    if (placeOf(error)) reportProblem('page/error', error);
  };
  const onError = (e: ErrorEvent) => report(e.error);
  const onRejection = (e: PromiseRejectionEvent) => report(e.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
