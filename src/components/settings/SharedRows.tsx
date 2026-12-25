'use client';

import { DEPTH_PRESETS, type ClassificationProfileName } from '@/lib/constants';
import type { AnalysisDepth } from '@/lib/types';
import type { SettingsState } from '@/components/ui/SettingsDrawer';
import { LOCALES, LOCALE_NATIVE_NAMES, type Locale, type MessageKey } from '@/i18n';
import { useMessages } from '@/i18n/useMessages';
import { Row, SELECT_CLASS, Toggle } from './controls';

/** Rows that the settings page and the quick settings drawer both show. */
interface RowsProps {
  settings: SettingsState;
  onChange: (patch: Partial<SettingsState>) => void;
}

const DEPTH_KEY: Record<AnalysisDepth, MessageKey> = {
  quick: 'input.depthQuick',
  standard: 'input.depthStandard',
  deep: 'input.depthDeep',
};

export function LanguageRow({ settings, onChange }: RowsProps): React.JSX.Element {
  const { t } = useMessages();
  return (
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
            {/* English is the source; the other three are machine-assisted and
                wait for a native speaker's review, so the list says so. */}
            {l !== 'en' ? ` — ${t('settings.machineAssistedShort')}` : ''}
          </option>
        ))}
      </select>
    </Row>
  );
}

export function SoundsRow({ settings, onChange }: RowsProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <Row label={t('settings.sounds')}>
      <Toggle
        checked={settings.sounds}
        onChange={(v) => onChange({ sounds: v })}
        label={t('settings.sounds')}
      />
    </Row>
  );
}

export function ArrowsRow({ settings, onChange }: RowsProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <Row label={t('settings.bestMoveArrows')} hint={t('settings.arrowsHelp')}>
      <Toggle
        checked={settings.showArrows}
        onChange={(v) => onChange({ showArrows: v })}
        label={t('settings.bestMoveArrows')}
      />
    </Row>
  );
}

export function CoordinatesRow({ settings, onChange }: RowsProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <Row label={t('settings.boardCoordinates')}>
      <select
        className={SELECT_CLASS}
        value={settings.coordinates}
        onChange={(e) => onChange({ coordinates: e.target.value as SettingsState['coordinates'] })}
        aria-label={t('settings.boardCoordinates')}
      >
        <option value="inside">{t('settings.coordInside')}</option>
        <option value="outside">{t('settings.coordOutside')}</option>
        <option value="off">{t('settings.coordOff')}</option>
      </select>
    </Row>
  );
}

/** Speed and strictness of the analysis. */
export function AnalysisRows({ settings, onChange }: RowsProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <>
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
    </>
  );
}
