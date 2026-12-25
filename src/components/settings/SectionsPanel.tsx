'use client';

import { useMessages } from '@/i18n/useMessages';
import { useSound } from '@/hooks/useSound';
import { SOUND_THEME_DEFS } from '@/themes/sounds';
import type { DraftProps } from './BoardPiecesTabs';
import Button from '@/components/ui/Button';
import EngineOptions from './EngineOptions';
import { AnalysisRows, ArrowsRow, CoordinatesRow, LanguageRow, SoundsRow } from './SharedRows';
import { Row, Segmented, Toggle } from './controls';

export type SettingsSection =
  'board-pieces' | 'gameplay' | 'interface' | 'sounds' | 'accessibility' | 'language';

export function GameplaySection({ draft, patch }: DraftProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <div>
      <p className="mb-2 text-sm text-muted">{t('settingsPage.gameplayHelp')}</p>
      <AnalysisRows settings={draft} onChange={patch} />
      <ArrowsRow settings={draft} onChange={patch} />
      <EngineOptions settings={draft} onChange={patch} />
    </div>
  );
}

export function InterfaceSection({ draft, patch }: DraftProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <div>
      <p className="mb-2 text-sm text-muted">{t('settingsPage.interfaceHelp')}</p>
      <Row label={t('settings.theme')}>
        <Segmented
          label={t('settings.theme')}
          value={draft.theme}
          options={[
            { value: 'dark', label: t('settings.themeDark') },
            { value: 'light', label: t('settings.themeLight') },
          ]}
          onChange={(v) => patch({ theme: v })}
        />
      </Row>
    </div>
  );
}

export function SoundsSection({ draft, patch }: DraftProps): React.JSX.Element {
  const { t } = useMessages();
  const { playPreview } = useSound();
  return (
    <div>
      <p className="mb-2 text-sm text-muted">{t('settingsPage.soundsHelp')}</p>
      <SoundsRow settings={draft} onChange={patch} />
      <Row label={t('settingsPage.soundTheme')}>
        <span className="flex flex-wrap items-center gap-2">
          <Segmented
            label={t('settingsPage.soundTheme')}
            value={draft.soundThemeId}
            options={SOUND_THEME_DEFS.map((d) => ({ value: d.id, label: t(d.labelKey) }))}
            onChange={(v) => patch({ soundThemeId: v })}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => playPreview('move', draft.soundThemeId, draft.soundVolume)}
          >
            {t('settingsPage.testSound')}
          </Button>
        </span>
      </Row>
      <Row label={t('settingsPage.soundVolume')}>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(draft.soundVolume * 100)}
          onChange={(e) => patch({ soundVolume: Number(e.target.value) / 100 })}
          aria-label={t('settingsPage.soundVolume')}
          className="w-44 max-w-full accent-accent"
        />
      </Row>
    </div>
  );
}

export function AccessibilitySection({ draft, patch }: DraftProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <div>
      <p className="mb-2 text-sm text-muted">{t('settingsPage.accessibilityHelp')}</p>
      <CoordinatesRow settings={draft} onChange={patch} />
      <Row label={t('settingsPage.highlightStyle')}>
        <Segmented
          label={t('settingsPage.highlightStyle')}
          value={draft.highlightStyle}
          options={[
            { value: 'solid', label: t('settingsPage.highlightSolid') },
            { value: 'ring', label: t('settingsPage.highlightRing') },
          ]}
          onChange={(v) => patch({ highlightStyle: v })}
        />
      </Row>
      <Row label={t('settingsPage.moveHints')}>
        <Segmented
          label={t('settingsPage.moveHints')}
          value={draft.moveHintStyle}
          options={[
            { value: 'dots', label: t('settingsPage.hintsDots') },
            { value: 'rings', label: t('settingsPage.hintsRings') },
            { value: 'none', label: t('settingsPage.hintsNone') },
          ]}
          onChange={(v) => patch({ moveHintStyle: v })}
        />
      </Row>
      <Row label={t('settingsPage.shortcuts')} hint={t('settingsPage.shortcutsHint')}>
        <Toggle
          checked={draft.shortcuts}
          label={t('settingsPage.shortcuts')}
          onChange={(on) => patch({ shortcuts: on })}
        />
      </Row>
      <Row label={t('settingsPage.lowPowerBackgrounds')}>
        <Toggle
          checked={draft.lowPowerBackgrounds}
          label={t('settingsPage.lowPowerBackgrounds')}
          onChange={(on) => patch({ lowPowerBackgrounds: on })}
        />
      </Row>
    </div>
  );
}

export function LanguageSection({ draft, patch }: DraftProps): React.JSX.Element {
  const { t } = useMessages();
  return (
    <div>
      <p className="mb-2 text-sm text-muted">{t('settingsPage.languageHelp')}</p>
      <LanguageRow settings={draft} onChange={patch} />
    </div>
  );
}
