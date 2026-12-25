'use client';

import { useId, useRef, useState } from 'react';
import { useMessages } from '@/i18n/useMessages';
import { getBackgroundDef } from '@/themes/backgrounds';
import { getBoardThemeDef } from '@/themes/boards';
import { PIECE_SET_DEFS } from '@/themes/pieces';
import { PRESET_DEFS, randomSelection, type PresetDef } from '@/themes/presets';
import {
  addUserPreset,
  createUserPreset,
  duplicateUserPreset,
  removeUserPreset,
  renameUserPreset,
  type UserPreset,
} from '@/themes/userPresets';
import { exportPresetJson, parsePresetImport } from '@/themes/presetTransfer';
import type { ThemeSelection } from '@/themes/types';
import MiniPreview from './MiniPreview';
import { backgroundCss, type DraftProps } from './BoardPiecesTabs';
import Button from '@/components/ui/Button';
import { INPUT_CLASS, Row, Toggle } from './controls';

function selectionOf(s: ThemeSelection): ThemeSelection {
  return {
    boardTheme: s.boardTheme,
    pieceSet: s.pieceSet,
    backgroundId: s.backgroundId,
    soundThemeId: s.soundThemeId,
    animationStyleId: s.animationStyleId,
  };
}

function sameSelection(a: ThemeSelection, b: ThemeSelection): boolean {
  const x = selectionOf(a);
  const y = selectionOf(b);
  return (
    x.boardTheme === y.boardTheme &&
    x.pieceSet === y.pieceSet &&
    x.backgroundId === y.backgroundId &&
    x.soundThemeId === y.soundThemeId &&
    x.animationStyleId === y.animationStyleId
  );
}

function PresetCard({
  name,
  selection,
  active,
  onApply,
  onPreview,
  onPreviewEnd,
}: {
  name: string;
  selection: ThemeSelection;
  active: boolean;
  onApply: () => void;
  onPreview: () => void;
  onPreviewEnd: () => void;
}): React.JSX.Element {
  const { t } = useMessages();
  const detailsId = useId();
  const board = getBoardThemeDef(selection.boardTheme);
  const bg = getBackgroundDef(selection.backgroundId);
  const pieces = PIECE_SET_DEFS.find((d) => d.id === selection.pieceSet);
  if (!board) return <></>;
  return (
    <button
      type="button"
      onClick={onApply}
      onMouseEnter={onPreview}
      onMouseLeave={onPreviewEnd}
      onFocus={onPreview}
      onBlur={onPreviewEnd}
      aria-pressed={active}
      aria-label={name}
      aria-describedby={detailsId}
      className={`relative overflow-hidden rounded-base bg-panel text-left ring-2 transition ${
        active ? 'ring-accent' : 'ring-line hover:ring-muted'
      }`}
    >
      <span
        className="flex items-center justify-center px-2 py-3"
        style={bg ? backgroundCss(bg) : undefined}
      >
        <MiniPreview
          board={board}
          pieceSet={selection.pieceSet}
          coordinates="inside"
          highlightStyle="solid"
          moveHintStyle="dots"
          size={22}
        />
      </span>
      <span className="block px-2 pt-1.5 text-xs font-semibold text-ink">{name}</span>
      <span id={detailsId} className="block px-2 pb-2 pt-0.5 text-xs text-muted">
        {[board, pieces, bg].map((d) => d && t(d.labelKey)).join(' · ')}
      </span>
      {active && (
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-xs font-black text-onaccent shadow"
        >
          ✓
        </span>
      )}
    </button>
  );
}

export default function PresetsPanel({ draft, patch, hover }: DraftProps): React.JSX.Element {
  const { t } = useMessages();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const applySelection = (sel: ThemeSelection): void => {
    patch(selectionOf(sel));
    setNotice(t('settingsPage.presetApplied'));
  };

  const handleImportFile = async (file: File): Promise<void> => {
    const text = await file.text();
    const result = parsePresetImport(text);
    if (!result.ok) {
      setNotice(t('settingsPage.importError'));
      return;
    }
    patch({ userPresets: addUserPreset(draft.userPresets, result.preset) });
    setNotice(
      result.replaced.length > 0
        ? t('settingsPage.importPartial')
        : t('settingsPage.importSuccess'),
    );
  };

  const handleExport = (preset: UserPreset | PresetDef): void => {
    const name = 'name' in preset ? preset.name : t(preset.labelKey);
    const json = exportPresetJson({ ...selectionOf(preset), name });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[^\w-]+/g, '-').toLowerCase()}.preset.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <p className="mb-3 text-sm text-muted">{t('settingsPage.presetsHelp')}</p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => applySelection(randomSelection())}>
          {t('settingsPage.surpriseMe')}
        </Button>
        <span className="text-sm text-muted" role="status" aria-live="polite">
          {notice}
        </span>
      </div>
      <Row label={t('settingsPage.randomizeAfterGame')}>
        <Toggle
          checked={draft.randomizeThemesAfterGame}
          label={t('settingsPage.randomizeAfterGame')}
          onChange={(v) => patch({ randomizeThemesAfterGame: v })}
        />
      </Row>

      <h2 className="mb-2 mt-5 text-sm font-bold text-ink">{t('settingsPage.samplePresets')}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {PRESET_DEFS.map((preset) => (
          <PresetCard
            key={preset.id}
            name={t(preset.labelKey)}
            selection={preset}
            active={sameSelection(draft, preset)}
            onApply={() => applySelection(preset)}
            onPreview={() => hover(selectionOf(preset))}
            onPreviewEnd={() => hover(null)}
          />
        ))}
      </div>

      <h2 className="mb-2 mt-6 text-sm font-bold text-ink">{t('settingsPage.myPresets')}</h2>
      {draft.userPresets.length === 0 ? (
        <p className="text-sm text-muted">{t('settingsPage.noUserPresets')}</p>
      ) : (
        <ul className="divide-y divide-line rounded-base bg-panel ring-1 ring-line">
          {draft.userPresets.map((preset) => (
            <li key={preset.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              {editingId === preset.id ? (
                <input
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={() => {
                    patch({
                      userPresets: renameUserPreset(draft.userPresets, preset.id, editingName),
                    });
                    setEditingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  aria-label={t('settingsPage.presetNameLabel')}
                  className="min-w-0 flex-1 rounded bg-panel2 px-2 py-1 text-sm text-ink ring-1 ring-line"
                  autoFocus
                />
              ) : (
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink"
                  onClick={() => applySelection(preset)}
                  aria-label={t('settingsPage.applyPreset', { name: preset.name })}
                >
                  {preset.name}
                </button>
              )}
              <span className="flex flex-wrap gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`${t('settingsPage.renamePreset')}: ${preset.name}`}
                  onClick={() => {
                    setEditingId(preset.id);
                    setEditingName(preset.name);
                  }}
                >
                  {t('settingsPage.renamePreset')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`${t('settingsPage.duplicatePreset')}: ${preset.name}`}
                  onClick={() =>
                    patch({ userPresets: duplicateUserPreset(draft.userPresets, preset.id) })
                  }
                >
                  {t('settingsPage.duplicatePreset')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`${t('settingsPage.exportPreset')}: ${preset.name}`}
                  onClick={() => handleExport(preset)}
                >
                  {t('settingsPage.exportPreset')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`${t('settingsPage.deletePreset')}: ${preset.name}`}
                  onClick={() =>
                    patch({ userPresets: removeUserPreset(draft.userPresets, preset.id) })
                  }
                >
                  {t('settingsPage.deletePreset')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xs font-medium text-muted">
            {t('settingsPage.presetNameLabel')}
          </span>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t('settingsPage.presetNamePlaceholder')}
            maxLength={60}
            className={`text-sm ${INPUT_CLASS}`}
          />
        </label>
        <Button
          variant="secondary"
          disabled={newName.trim().length === 0}
          onClick={() => {
            patch({
              userPresets: addUserPreset(
                draft.userPresets,
                createUserPreset(newName, selectionOf(draft)),
              ),
            });
            setNewName('');
          }}
        >
          {t('settingsPage.createPreset')}
        </Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>
          {t('settingsPage.importPreset')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          aria-label={t('settingsPage.importPresetLabel')}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportFile(file);
            e.target.value = '';
          }}
        />
      </div>
      <p className="mt-4 text-xs text-muted">{t('settingsPage.originalArtNote')}</p>
    </div>
  );
}
