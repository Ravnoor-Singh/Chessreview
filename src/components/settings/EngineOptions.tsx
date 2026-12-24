'use client';

import type { SettingsState } from '@/components/ui/SettingsDrawer';
import { budgetRulesSummary } from '@/engine/budget';
import { ENGINE_FILES, findManifestFile, formatFileSize } from '@/engine/engineManifest';
import { useEngineAvailability } from '@/hooks/useEngineManifest';
import { useMessages } from '@/i18n/useMessages';
import { Disclosure, Row, SELECT_CLASS, Toggle } from './controls';

/** Build-preference values in display order ('auto' is always offered). */
const BUILD_OPTIONS = ['auto', 'multi', 'single', 'lite'] as const;
const BUILD_KEY = {
  auto: 'settings.buildAuto',
  multi: 'settings.buildMulti',
  single: 'settings.buildSingle',
  lite: 'settings.buildLite',
} as const;

/** The options most people never need, folded away under the basic ones. */
export default function EngineOptions({
  settings,
  onChange,
  children,
}: {
  settings: SettingsState;
  onChange: (patch: Partial<SettingsState>) => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { t, locale } = useMessages();
  // Engine availability for THIS deployment (Prompt 7): the manifest lists
  // exactly the builds the active ENGINE_BUNDLE profile shipped. Null =
  // unknown (still loading / manifest unavailable) → offer every build.
  const availability = useEngineAvailability();
  const shippedModes = availability?.modes ?? null;
  const liteOnlyDeployment = shippedModes?.length === 1 && shippedModes[0] === 'lite';
  const offered = (value: (typeof BUILD_OPTIONS)[number]): boolean =>
    value === 'auto' || shippedModes === null || shippedModes.includes(value);
  const sizeSuffix = (value: (typeof BUILD_OPTIONS)[number]): string => {
    if (value === 'auto' || !availability) return '';
    const entry = findManifestFile(availability.manifest, ENGINE_FILES[value].wasm);
    return entry ? ` · ${formatFileSize(entry.size, locale)}` : '';
  };
  const savedBuild = settings.engineBuild ?? 'auto';

  const numberRow = (
    key: 'multiPv' | 'threads' | 'hashMb',
    values: number[],
    label: string,
    ariaLabel: string,
    hint: string,
  ) => (
    <Row label={label} hint={hint}>
      <select
        className={SELECT_CLASS}
        value={settings[key]}
        onChange={(e) => onChange({ [key]: Number(e.target.value) })}
        aria-label={ariaLabel}
      >
        {[...new Set([...values, settings[key]])]
          .sort((a, b) => a - b)
          .map((v) => (
            <option key={v} value={v}>
              {v === 0 ? t('settings.buildAuto') : v}
            </option>
          ))}
      </select>
    </Row>
  );

  return (
    <>
      {liteOnlyDeployment ? (
        <p className="py-1 text-xs leading-relaxed text-muted" role="note">
          {t('settings.engineBundleLiteOnly')}
        </p>
      ) : null}
      <Disclosure
        label={t('settings.advancedEngine')}
        className="mt-2 rounded-base border bg-panel px-3"
      >
        <div className="border-t py-1">
          <p className="py-1 text-xs leading-relaxed text-muted">
            {budgetRulesSummary(settings.depth, locale)} {t('settings.budgetExtra')}
          </p>
          <Row label={t('settings.engineBuild')} hint={t('settings.engineBuildHelp')}>
            <select
              className={SELECT_CLASS}
              // A saved preference for a build this deployment did not ship
              // cannot be honored: display Auto (the loader's fallback does
              // the same at runtime) without rewriting the saved setting.
              value={offered(savedBuild) ? savedBuild : 'auto'}
              onChange={(e) =>
                onChange({ engineBuild: e.target.value as SettingsState['engineBuild'] })
              }
              aria-label={t('settings.engineBuild')}
            >
              {BUILD_OPTIONS.filter(offered).map((value) => (
                <option key={value} value={value}>
                  {t(BUILD_KEY[value])}
                  {sizeSuffix(value)}
                </option>
              ))}
            </select>
          </Row>
          {numberRow(
            'multiPv',
            [1, 2, 3, 4, 5],
            t('settings.linesMultiPv'),
            t('settings.linesLabel'),
            t('settings.linesHelp'),
          )}
          {numberRow(
            'threads',
            [0, 1, 2, 3, 4, 5, 6, 7, 8],
            t('settings.threads'),
            t('settings.threadsLabel'),
            t('settings.threadsHelp'),
          )}
          {numberRow(
            'hashMb',
            [0, 16, 32, 64, 128, 256, 512],
            t('settings.hash'),
            t('settings.hashLabel'),
            t('settings.hashHelp'),
          )}
          <Row label={t('settings.parallelWorkers')} hint={t('settings.parallelWorkersHelp')}>
            <Toggle
              checked={settings.parallelWorkers}
              onChange={(v) => onChange({ parallelWorkers: v })}
              label={t('settings.parallelWorkers')}
            />
          </Row>
          {children}
        </div>
      </Disclosure>
    </>
  );
}
