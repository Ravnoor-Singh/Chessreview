'use client';

import { useMessages } from '@/i18n/useMessages';
import { tabClass } from '@/components/settings/controls';
import type { MessageKey } from '@/i18n';
import { moveTabFocus } from '@/lib/tabs';

export type InputTab = 'pgn' | 'fen' | 'link' | 'image';

export interface InputTabsProps {
  tab: InputTab;
  onChange: (tab: InputTab) => void;
}

const TABS: { id: InputTab; labelKey: MessageKey }[] = [
  { id: 'pgn', labelKey: 'input.tabPgn' },
  { id: 'fen', labelKey: 'input.tabFen' },
  { id: 'link', labelKey: 'input.tabLink' },
  { id: 'image', labelKey: 'input.tabImage' },
];

export default function InputTabs({ tab, onChange }: InputTabsProps) {
  const { t } = useMessages();
  return (
    <div
      className="flex gap-0.5 rounded-base bg-panel2 p-1 sm:gap-1"
      role="tablist"
      onKeyDown={moveTabFocus}
      aria-label={t('input.inputMethodLabel')}
    >
      {TABS.map((tabDef) => {
        const active = tabDef.id === tab;
        return (
          <button
            key={tabDef.id}
            type="button"
            role="tab"
            id={`input-tab-${tabDef.id}`}
            aria-controls="input-panel"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tabDef.id)}
            className={`flex-auto max-sm:px-2 ${tabClass(active)}`}
          >
            {t(tabDef.labelKey)}
          </button>
        );
      })}
    </div>
  );
}
