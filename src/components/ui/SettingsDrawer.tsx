'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { EngineBuildPreference } from '@/engine/engineManifest';
import { formatFileSize } from '@/engine/engineManifest';
import { DEPTH_PRESETS, type ClassificationProfileName } from '@/lib/constants';
import type { AnalysisDepth } from '@/lib/types';
import { clearPositionCache, getCacheStats, type CacheStats } from '@/engine/cache';
import { boardThemeTokens } from '@/lib/boardThemes';
import type { CustomBackgroundSettings } from '@/themes/customBackground';
import { PIECE_SETS, pieceSetInfo } from '@/lib/pieces';
import { PieceImage } from '@/components/board/Piece';
import StorageSection from '@/components/ui/StorageSection';
import InstallAppButton from '@/components/pwa/InstallAppButton';
import { LOCALES, LOCALE_NATIVE_NAMES, type Locale, type MessageKey } from '@/i18n';
import type { UserPreset } from '@/themes/userPresets';
import { useMessages } from '@/i18n/useMessages';
import { useModal } from '@/hooks/useModal';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/Icon';
import EngineOptions from '@/components/settings/EngineOptions';
import { Row, SELECT_CLASS, Toggle } from '@/components/settings/controls';

/** Where board coordinates render (Prompt 7; replaces the old boolean). */
export type CoordinatesMode = 'inside' | 'outside' | 'off';

/**
 * Settings shape owned by this file — the coordinator's settings store
 * imports `SettingsState` from here.
 */
export interface SettingsState {
  theme: 'dark' | 'light';
  /** Board theme id — a registry id (src/themes/boards.ts); validated in migration. */
  boardTheme: string;
  /** Piece set id — a registry id (src/themes/pieces.ts); validated in migration. */
  pieceSet: string;
  sounds: boolean;
  coordinates: CoordinatesMode;
  /** Board max-width in px (320–760), applied to review + input boards. */
  boardSizePx: number;
  showArrows: boolean;
  animationMs: number;
  depth: 'quick' | 'standard' | 'deep';
  multiPv: number;
  threads: number;
  hashMb: number;
  parallelWorkers: boolean;
  engineBuild: EngineBuildPreference;
  /** Classification strictness profile (Prompt 4). Optional for persisted-settings compatibility. */
  classification?: ClassificationProfileName;
  /** UI locale (Prompt 10). Optional for persisted-settings compatibility. */
  locale?: Locale;
  /** Page background theme id (Themes & Presets, Stage A). Registry: src/themes/backgrounds.ts. */
  backgroundId: string;
  /** Sound theme id (Themes & Presets, Stage A). Registry: src/themes/sounds.ts. */
  soundThemeId: string;
  /** Piece animation style id (Themes & Presets, Stage A). Registry: src/themes/animations.ts. */
  animationStyleId: string;
  /** How the last-move highlight is drawn (Themes & Presets, Stage A). */
  highlightStyle: 'solid' | 'ring';
  /** Keys that act anywhere on the review page. */
  shortcuts: boolean;
  /** How legal-move hints are drawn (Themes & Presets, Stage A). */
  moveHintStyle: 'dots' | 'rings' | 'none';
  /** Favorite theme assets, stored as `<kind>:<id>` (Themes & Presets, Stage A). */
  favorites: string[];
  /** User-created presets (Themes & Presets, Stage A). */
  userPresets: UserPreset[];
  /** Apply a random theme combination whenever a new game review starts. */
  randomizeThemesAfterGame: boolean;
  /** User-built background values (color/gradient/scrim) (Themes & Presets, Stage B). */
  customBackground: CustomBackgroundSettings;
  /** Disable animated page backgrounds (Themes & Presets, Stage B). */
  lowPowerBackgrounds: boolean;
  /** Send error reports (src/lib/problems.ts). */
  errorReports: boolean;
  /** Master volume for move sounds, 0..1 (Themes & Presets, Stage C). */
  soundVolume: number;
  /** Hide all pieces on the board (Themes & Presets, Stage C). */
  blindfoldMode: boolean;
}

export interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: SettingsState;
  onChange: (patch: Partial<SettingsState>) => void;
}

const DEPTH_KEY: Record<AnalysisDepth, MessageKey> = {
  quick: 'input.depthQuick',
  standard: 'input.depthStandard',
  deep: 'input.depthDeep',
};

const THEME_NAME_KEY: Record<string, MessageKey> = {
  green: 'settings.themeGreen',
  brown: 'settings.themeBrown',
  blue: 'settings.themeBlue',
  grey: 'settings.themeGrey',
  purple: 'settings.themePurple',
  wood: 'settings.themeWood',
};

/**
 * The drawer is the QUICK picker: it shows the original six boards
 * (the full 34-board catalogue lives on the /settings page, linked
 * at the top of this drawer).
 */
const QUICK_BOARD_IDS = ['green', 'brown', 'blue', 'grey', 'purple', 'wood'] as const;
/** The drawer stays a quick picker: the default and the original five sets only — the full catalogue lives on the settings page. */
const QUICK_PIECE_IDS = [
  'studio',
  'cburnett',
  'neo',
  'staunton-wood',
  'minimal',
  'high-contrast',
] as const;

export default function SettingsDrawer({ open, onClose, settings, onChange }: SettingsDrawerProps) {
  const { t, locale } = useMessages();
  const dialogRef = useModal(open, onClose);
  // prefers-reduced-motion (Prompt 6 audit): framer-motion animations are
  // JS-driven, so the global CSS kill-switch cannot reach them — honor
  // the media query here by removing the slide/fade entirely.
  const reduceMotion = useReducedMotion();
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [cacheNote, setCacheNote] = useState<MessageKey | null>(null);

  // Cache statistics (position count + approximate size), refreshed when
  // the drawer opens and after a clear.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void getCacheStats().then((s) => {
      if (alive) setCacheStats(s);
    });
    return () => {
      alive = false;
    };
  }, [open]);

  const handleClearCache = (): void => {
    clearPositionCache().then(
      () => {
        setCacheNote('review.engineCacheCleared');
        void getCacheStats().then(setCacheStats);
      },
      () => setCacheNote('errors.savedDataUnchanged'),
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label={t('common.closeSettings')}
            tabIndex={-1}
            onClick={onClose}
            className="fixed inset-0 z-40 h-full w-full cursor-default bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : undefined}
          />
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t('common.settings')}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-sm flex-col bg-panel shadow-2xl outline-none ring-1 ring-line"
            initial={{ x: reduceMotion ? 0 : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: reduceMotion ? 0 : '100%' }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'tween', duration: 0.22, ease: 'easeOut' }
            }
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-lg font-bold text-ink">{t('settings.title')}</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label={t('common.closeSettings')}
              >
                <Icon name="close" />
              </Button>
            </div>

            <div className="border-b border-line px-4 py-2.5">
              <Link
                href="/settings"
                onClick={onClose}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline"
              >
                {t('settings.fullSettingsPage')}
              </Link>
            </div>

            <div className="flex-1 divide-y divide-line overflow-y-auto px-4">
              <section className="py-3" aria-label={t('settings.appearance')}>
                <h3 className="mb-1 text-xs font-semibold text-muted">
                  {t('settings.appearance')}
                </h3>
                <Row label={t('settings.theme')}>
                  <select
                    className={SELECT_CLASS}
                    value={settings.theme}
                    onChange={(e) => onChange({ theme: e.target.value as SettingsState['theme'] })}
                    aria-label={t('settings.theme')}
                  >
                    <option value="dark">{t('settings.themeDark')}</option>
                    <option value="light">{t('settings.themeLight')}</option>
                  </select>
                </Row>
                <Row label={t('settings.language')}>
                  <select
                    className={SELECT_CLASS}
                    value={settings.locale ?? 'en'}
                    onChange={(e) => onChange({ locale: e.target.value as Locale })}
                    aria-label={t('settings.languageLabel')}
                  >
                    {LOCALES.map((l) => (
                      <option key={l} value={l}>
                        {LOCALE_NATIVE_NAMES[l]}
                        {/* Review status (Prompt 10): English is the source
                            catalogue; the other three are machine-assisted
                            and pending native-speaker review — say so in
                            the list itself, per the honesty rule. */}
                        {l !== 'en' ? ` — ${t('settings.machineAssistedShort')}` : ''}
                      </option>
                    ))}
                  </select>
                </Row>
                <div className="py-2">
                  <span className="text-sm text-ink">{t('settings.boardTheme')}</span>
                  <div
                    className="mt-2 grid grid-cols-3 gap-2"
                    role="group"
                    aria-label={t('settings.boardTheme')}
                  >
                    {QUICK_BOARD_IDS.map((id) => {
                      const tokens = boardThemeTokens(id);
                      const active =
                        settings.boardTheme === id ||
                        (id === 'grey' && settings.boardTheme === 'gray');
                      const name = t(THEME_NAME_KEY[id] ?? 'settings.themeGreen');
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          aria-label={t('settings.boardThemeName', { name })}
                          onClick={() => onChange({ boardTheme: id })}
                          className={`overflow-hidden rounded ring-2 transition ${
                            active ? 'ring-accent' : 'ring-line hover:ring-muted'
                          }`}
                        >
                          <span className="grid grid-cols-2" aria-hidden>
                            <span
                              className="h-6"
                              style={{
                                backgroundColor: tokens.light,
                                backgroundImage: tokens.textureLight,
                              }}
                            />
                            <span
                              className="h-6"
                              style={{
                                backgroundColor: tokens.dark,
                                backgroundImage: tokens.textureDark,
                              }}
                            />
                            <span
                              className="h-6"
                              style={{
                                backgroundColor: tokens.dark,
                                backgroundImage: tokens.textureDark,
                              }}
                            />
                            <span
                              className="h-6"
                              style={{
                                backgroundColor: tokens.light,
                                backgroundImage: tokens.textureLight,
                              }}
                            />
                          </span>
                          <span className="block bg-panel2 py-1 text-center text-xs font-semibold text-ink">
                            {name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="py-2">
                  <span className="text-sm text-ink">{t('settings.pieceSet')}</span>
                  <div
                    className="mt-2 grid grid-cols-3 gap-2"
                    role="group"
                    aria-label={t('settings.pieceSet')}
                  >
                    {PIECE_SETS.filter((set) =>
                      (QUICK_PIECE_IDS as readonly string[]).includes(set.id),
                    ).map((set) => {
                      const tokens = boardThemeTokens(settings.boardTheme);
                      const active = settings.pieceSet === set.id;
                      const name = t(`themes.pieces.${set.id}` as MessageKey);
                      return (
                        <button
                          key={set.id}
                          type="button"
                          aria-pressed={active}
                          aria-label={t('settings.pieceSetName', { name })}
                          onClick={() => onChange({ pieceSet: set.id })}
                          className={`overflow-hidden rounded ring-2 transition ${
                            active ? 'ring-accent' : 'ring-line hover:ring-muted'
                          }`}
                        >
                          <span className="grid grid-cols-2" aria-hidden>
                            <span
                              className="flex h-10 items-center justify-center"
                              style={{ backgroundColor: tokens.light }}
                            >
                              <span className="block h-9 w-9">
                                <PieceImage piece="wN" pieceSet={set.id} />
                              </span>
                            </span>
                            <span
                              className="flex h-10 items-center justify-center"
                              style={{ backgroundColor: tokens.dark }}
                            >
                              <span className="block h-9 w-9">
                                <PieceImage piece="bQ" pieceSet={set.id} />
                              </span>
                            </span>
                          </span>
                          <span className="block bg-panel2 px-1 py-1 text-center text-xs font-semibold leading-tight text-ink">
                            {name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs leading-snug text-muted">
                    {pieceSetInfo(settings.pieceSet).name} —{' '}
                    {pieceSetInfo(settings.pieceSet).credit}.
                  </p>
                </div>
                <Row label={t('settings.sounds')}>
                  <Toggle
                    checked={settings.sounds}
                    onChange={(v) => onChange({ sounds: v })}
                    label={t('settings.sounds')}
                  />
                </Row>
                <Row label={t('settings.boardCoordinates')}>
                  <select
                    className={SELECT_CLASS}
                    value={settings.coordinates}
                    onChange={(e) => onChange({ coordinates: e.target.value as CoordinatesMode })}
                    aria-label={t('settings.boardCoordinates')}
                  >
                    <option value="inside">{t('settings.coordInside')}</option>
                    <option value="outside">{t('settings.coordOutside')}</option>
                    <option value="off">{t('settings.coordOff')}</option>
                  </select>
                </Row>
                <Row
                  label={t('settings.boardSize', { px: settings.boardSizePx })}
                  hint={t('settings.boardSizeHelp')}
                >
                  <input
                    type="range"
                    min={320}
                    max={760}
                    step={10}
                    value={settings.boardSizePx}
                    onChange={(e) => onChange({ boardSizePx: Number(e.target.value) })}
                    aria-label={t('settings.boardSizeLabel')}
                    className="w-36 max-w-full accent-accent"
                  />
                </Row>
                <Row label={t('settings.bestMoveArrows')} hint={t('settings.arrowsHelp')}>
                  <Toggle
                    checked={settings.showArrows}
                    onChange={(v) => onChange({ showArrows: v })}
                    label={t('settings.bestMoveArrows')}
                  />
                </Row>
                <Row label={t('settings.animationSpeed', { ms: settings.animationMs })}>
                  <input
                    type="range"
                    min={0}
                    max={300}
                    step={10}
                    value={settings.animationMs}
                    onChange={(e) => onChange({ animationMs: Number(e.target.value) })}
                    aria-label={t('settings.animationSpeedLabel')}
                    className="w-36 max-w-full accent-accent"
                  />
                </Row>
              </section>

              <section className="py-3" aria-label={t('settings.engineSection')}>
                <h3 className="mb-1 text-xs font-semibold text-muted">
                  {t('settings.engineSection')}
                </h3>
                <Row label={t('settings.analysisDepth')} hint={t('settings.speedQualityHelp')}>
                  <select
                    className={SELECT_CLASS}
                    value={settings.depth}
                    onChange={(e) => onChange({ depth: e.target.value as SettingsState['depth'] })}
                    aria-label={t('settings.analysisDepth')}
                  >
                    {(Object.keys(DEPTH_PRESETS) as AnalysisDepth[]).map((k) => (
                      <option key={k} value={k}>
                        {t(DEPTH_KEY[k])}
                      </option>
                    ))}
                  </select>
                </Row>
                <Row label={t('settings.classification')} hint={t('settings.classificationHelp')}>
                  <select
                    className={SELECT_CLASS}
                    value={settings.classification ?? 'balanced'}
                    onChange={(e) =>
                      onChange({ classification: e.target.value as ClassificationProfileName })
                    }
                    aria-label={t('settings.classificationProfile')}
                  >
                    <option value="strict">{t('settings.classificationStrict')}</option>
                    <option value="balanced">{t('settings.classificationBalanced')}</option>
                    <option value="generous">{t('settings.classificationGenerous')}</option>
                  </select>
                </Row>
                <EngineOptions settings={settings} onChange={onChange}>
                  <div className="py-3">
                    <Button variant="secondary" onClick={handleClearCache}>
                      {t('settings.clearEngineCache')}
                    </Button>
                    <p role="status" className="mt-1.5 text-xs font-semibold empty:sr-only">
                      {cacheNote && t(cacheNote)}
                    </p>
                    <p className="mt-1.5 text-xs text-muted">
                      {t('settings.cacheHelp')}
                      {cacheStats
                        ? ` ${t('settings.cacheCurrently', { count: cacheStats.count, size: formatFileSize(cacheStats.approxBytes, locale) })}`
                        : ''}
                    </p>
                  </div>
                </EngineOptions>
              </section>

              <section className="py-3" aria-label={t('settings.storageSection')}>
                <h3 className="mb-1 text-xs font-semibold text-muted">
                  {t('settings.storageSection')}
                </h3>
                <StorageSection />
              </section>

              <section className="py-3" aria-label={t('settings.appSection')}>
                <h3 className="mb-1 text-xs font-semibold text-muted">
                  {t('settings.appSection')}
                </h3>
                <InstallAppButton />
                <p className="py-1 text-xs leading-relaxed text-muted">{t('settings.appHelp')}</p>
                <Link
                  href="/privacy"
                  className="inline-flex min-h-11 items-center text-sm font-semibold underline"
                >
                  {t('help.privacyLink')}
                </Link>
              </section>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
