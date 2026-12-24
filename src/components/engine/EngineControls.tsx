'use client';

import { useMessages } from '@/i18n/useMessages';
import type { MessageKey } from '@/i18n';
import { Toggle } from '@/components/settings/controls';

export interface EngineControlsProps {
  enabled: boolean;
  onToggle: (v: boolean) => void;
  depthLabel: string;
  mode: 'multi' | 'single' | 'lite';
  engineName: string;
}

const MODE_LABEL: Record<EngineControlsProps['mode'], MessageKey> = {
  multi: 'engine.modeMulti',
  single: 'engine.modeSingle',
  lite: 'engine.modeLite',
};

export default function EngineControls({
  enabled,
  onToggle,
  depthLabel,
  mode,
  engineName,
}: EngineControlsProps) {
  const { t } = useMessages();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-base bg-panel px-3 py-2.5">
      <Toggle checked={enabled} onChange={onToggle} label={t('engine.toggleEngine')} />
      <span className="text-sm font-semibold text-ink">
        {enabled ? t('engine.engineOn') : t('engine.engineOff')}
      </span>
      <span className="text-xs text-muted">{depthLabel}</span>
      <span className="rounded-full bg-panel2 px-2 py-0.5 text-xs font-semibold text-muted">
        {t(MODE_LABEL[mode])}
      </span>
      <span className="ml-auto truncate text-xs text-muted">{engineName}</span>
    </div>
  );
}
