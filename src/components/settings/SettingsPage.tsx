'use client';

import { preloadPieceSet } from '@/lib/pieces';
import { moveTabFocus } from '@/lib/tabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MessageKey } from '@/i18n';
import { useMessages } from '@/i18n/useMessages';
import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';
import { Brand } from '@/components/ui/AppHeader';
import Button from '@/components/ui/Button';
import type { SettingsState } from '@/components/ui/SettingsDrawer';
import { getBackgroundDef } from '@/themes/backgrounds';
import { BOARD_THEME_DEFS, getBoardThemeDef } from '@/themes/boards';
import { PIECE_SET_DEFS } from '@/themes/pieces';
import { BACKGROUND_DEFS } from '@/themes/backgrounds';
import { PRESET_DEFS } from '@/themes/presets';
import MiniPreview from './MiniPreview';
import { INPUT_CLASS, SELECT_CLASS, tabClass } from './controls';
import {
  BackgroundTab,
  BoardsTab,
  PiecesTab,
  backgroundCss,
  type BoardPiecesTab,
} from './BoardPiecesTabs';
import PresetsPanel from './PresetsPanel';
import {
  AccessibilitySection,
  GameplaySection,
  InterfaceSection,
  LanguageSection,
  SoundsSection,
  type SettingsSection,
} from './SectionsPanel';

const SECTIONS: { id: SettingsSection; labelKey: MessageKey }[] = [
  { id: 'board-pieces', labelKey: 'settingsPage.navBoardPieces' },
  { id: 'gameplay', labelKey: 'settingsPage.navGameplay' },
  { id: 'interface', labelKey: 'settingsPage.navInterface' },
  { id: 'sounds', labelKey: 'settingsPage.navSounds' },
  { id: 'accessibility', labelKey: 'settingsPage.navAccessibility' },
  { id: 'language', labelKey: 'settingsPage.navLanguage' },
];

const TABS: { id: BoardPiecesTab; labelKey: MessageKey }[] = [
  { id: 'boards', labelKey: 'settingsPage.tabBoards' },
  { id: 'pieces', labelKey: 'settingsPage.tabPieces' },
  { id: 'background', labelKey: 'settingsPage.tabBackground' },
  { id: 'presets', labelKey: 'settingsPage.tabPresets' },
];

/** The part of the Navigation API used here; TypeScript does not describe it yet. */
interface NavigateEvent extends Event {
  navigationType: string;
  destination: { sameDocument: boolean };
}

interface SearchEntry {
  label: string;
  hint: string;
  go: () => void;
}

export default function SettingsPage(): React.JSX.Element {
  const { t } = useMessages();
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const [draft, setDraft] = useState<SettingsState>(settings);
  const [section, setSection] = useState<SettingsSection>('board-pieces');
  const [tab, setTab] = useState<BoardPiecesTab>('boards');
  const [query, setQuery] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [isReset, setIsReset] = useState(false);
  const touched = useRef(false);

  // Until the user edits, the draft follows the store (persist
  // rehydration and changes made elsewhere, e.g. the quick drawer).
  useEffect(() => {
    if (!touched.current) setDraft(settings);
  }, [settings]);

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings],
  );

  const patch = (p: Partial<SettingsState>): void => {
    touched.current = true;
    setSavedNotice(false);
    setIsReset(false);
    setDraft((d) => ({ ...d, ...p }));
  };

  // Hover/focus preview: cards report a temporary patch that only the
  // preview pane reflects; the draft itself changes on click/select.
  const [hoverPatch, setHoverPatch] = useState<Partial<SettingsState> | null>(null);
  const hover = (p: Partial<SettingsState> | null): void => setHoverPatch(p);
  const previewDraft: SettingsState = hoverPatch ? { ...draft, ...hoverPatch } : draft;

  // Fills in the draft only: nothing is lost until Save.
  const reset = (): void => {
    const { locale, favorites, userPresets, customBackground } = draft;
    patch({ ...DEFAULT_SETTINGS, locale, favorites, userPresets, customBackground });
    setIsReset(true);
  };

  const save = (): void => {
    update(draft);
    preloadPieceSet(draft.pieceSet); // So that all its pictures are there offline.
    touched.current = false;
    setSavedNotice(true);
  };

  const cancel = (): void => {
    if (dirty && !window.confirm(t('settingsPage.discardConfirm'))) return;
    touched.current = false;
    setDraft(settings);
  };

  // Unsaved-changes guards: browser unload, in-app links, Back/Forward,
  // Esc (cancel) and Ctrl/Cmd+S (save).
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
    };
    const onClick = (e: MouseEvent): void => {
      const anchor = (e.target as HTMLElement).closest?.('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('/settings')) return;
      if (!window.confirm(t('settingsPage.discardConfirm'))) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    // shortcut: browsers without the Navigation API do not ask on Back.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const onNavigate = (e: Event): void => {
      const { navigationType, destination } = e as NavigateEvent;
      // Another document unloads this one, and beforeunload asks then.
      if (navigationType !== 'traverse' || !destination.sameDocument || !e.cancelable) return;
      if (!window.confirm(t('settingsPage.discardConfirm'))) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    navigation?.addEventListener('navigate', onNavigate);
    return () => {
      navigation?.removeEventListener('navigate', onNavigate);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (query) setQuery('');
        else cancel();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, draft, settings, query]);

  const searchEntries = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];
    for (const s of SECTIONS) {
      entries.push({
        label: t(s.labelKey),
        hint: t('settingsPage.title'),
        go: () => setSection(s.id),
      });
    }
    for (const def of BOARD_THEME_DEFS) {
      entries.push({
        label: t(def.labelKey),
        hint: t('settingsPage.tabBoards'),
        go: () => {
          setSection('board-pieces');
          setTab('boards');
          patch({ boardTheme: def.id });
        },
      });
    }
    for (const def of PIECE_SET_DEFS) {
      entries.push({
        label: t(def.labelKey),
        hint: t('settingsPage.tabPieces'),
        go: () => {
          setSection('board-pieces');
          setTab('pieces');
          patch({ pieceSet: def.id });
        },
      });
    }
    for (const def of BACKGROUND_DEFS) {
      entries.push({
        label: t(def.labelKey),
        hint: t('settingsPage.tabBackground'),
        go: () => {
          setSection('board-pieces');
          setTab('background');
          patch({ backgroundId: def.id });
        },
      });
    }
    for (const def of PRESET_DEFS) {
      entries.push({
        label: t(def.labelKey),
        hint: t('settingsPage.tabPresets'),
        go: () => {
          setSection('board-pieces');
          setTab('presets');
          patch({
            boardTheme: def.boardTheme,
            pieceSet: def.pieceSet,
            backgroundId: def.backgroundId,
            soundThemeId: def.soundThemeId,
            animationStyleId: def.animationStyleId,
          });
        },
      });
    }
    return entries;
  }, [t]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return searchEntries.filter((e) => e.label.toLowerCase().includes(q)).slice(0, 8);
  }, [query, searchEntries]);

  const draftBoard = getBoardThemeDef(previewDraft.boardTheme);
  const draftBackground = getBackgroundDef(previewDraft.backgroundId);

  return (
    <div className="min-h-screen bg-page text-ink">
      <div className="mx-auto w-full max-w-6xl px-3 pt-2 sm:px-4">
        <header className="flex flex-wrap items-center gap-3">
          <Brand />
          <h1 className="border-l pl-3 text-lg font-bold">{t('settingsPage.title')}</h1>
          <div className="relative ml-auto w-full sm:max-w-xs">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('settingsPage.searchPlaceholder')}
              aria-label={t('settingsPage.searchLabel')}
              className={`text-sm ${INPUT_CLASS}`}
            />
            {query.trim() && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-base bg-panel shadow-xl ring-1 ring-line">
                {results.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-muted">
                    {t('settingsPage.searchNoResults')}
                  </p>
                ) : (
                  results.map((r, i) => (
                    <button
                      key={`${r.label}-${i}`}
                      type="button"
                      onClick={() => {
                        r.go();
                        setQuery('');
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-hover"
                    >
                      <span>{r.label}</span>
                      <span className="text-xs text-muted">{r.hint}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </header>

        <div className="mt-4 flex flex-col gap-5 md:mt-5 md:flex-row md:gap-6">
          <nav
            aria-label={t('settingsPage.navLabel')}
            className="shrink-0 md:sticky md:top-4 md:w-44 md:self-start"
          >
            {/* Phones: the list collapses to a select. */}
            <select
              aria-label={t('settingsPage.navLabel')}
              value={section}
              onChange={(e) => setSection(e.target.value as SettingsSection)}
              className={`w-full font-semibold md:hidden ${SELECT_CLASS}`}
            >
              {SECTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(s.labelKey)}
                </option>
              ))}
            </select>
            <ul className="hidden space-y-1 md:block">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSection(s.id)}
                    aria-current={section === s.id ? 'page' : undefined}
                    className={`w-full rounded-base px-3 py-2 text-left text-sm font-medium transition ${
                      section === s.id
                        ? 'bg-panel text-ink shadow ring-2 ring-accent'
                        : 'text-muted hover:bg-hover hover:text-ink'
                    }`}
                  >
                    {t(s.labelKey)}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <main className="min-w-0 flex-1">
            {section === 'board-pieces' && (
              <div className="flex flex-col gap-4 lg:flex-row lg:gap-6">
                <div className="min-w-0 flex-1">
                  <div
                    role="tablist"
                    onKeyDown={moveTabFocus}
                    aria-label={t('settingsPage.tabsLabel')}
                    className="mb-4 flex gap-0.5 rounded-base bg-panel2 p-1 sm:gap-1"
                  >
                    {TABS.map((tb) => (
                      <button
                        key={tb.id}
                        type="button"
                        role="tab"
                        id={`settings-tab-${tb.id}`}
                        aria-controls="settings-panel"
                        aria-selected={tab === tb.id}
                        tabIndex={tab === tb.id ? 0 : -1}
                        onClick={() => setTab(tb.id)}
                        className={`flex-auto max-sm:px-1.5 ${tabClass(tab === tb.id)}`}
                      >
                        {t(tb.labelKey)}
                      </button>
                    ))}
                  </div>
                  <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
                    {tab === 'boards' && <BoardsTab draft={draft} patch={patch} hover={hover} />}
                    {tab === 'pieces' && <PiecesTab draft={draft} patch={patch} hover={hover} />}
                    {tab === 'background' && (
                      <BackgroundTab draft={draft} patch={patch} hover={hover} />
                    )}
                    {tab === 'presets' && (
                      <PresetsPanel draft={draft} patch={patch} hover={hover} />
                    )}
                  </div>
                </div>
                <aside
                  aria-label={t('settingsPage.preview')}
                  className="shrink-0 max-lg:order-first lg:sticky lg:top-4 lg:self-start"
                >
                  <div
                    className="relative overflow-hidden rounded-base p-3 ring-1 ring-line lg:p-4"
                    style={draftBackground ? backgroundCss(draftBackground) : undefined}
                  >
                    {draftBackground && draftBackground.scrim.opacity > 0 && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0"
                        style={{
                          backgroundColor: draftBackground.scrim.color,
                          opacity: draftBackground.scrim.opacity,
                        }}
                      />
                    )}
                    <div className="relative flex justify-between gap-3 lg:block">
                      <h2
                        className="text-xs lg:mb-3 font-semibold"
                        style={{
                          // The preview frame is painted with the draft
                          // background (dark for 'standard'), so the label
                          // color follows the background's own theme.
                          color: draftBackground?.forTheme === 'light' ? '#45423b' : '#b8b4aa',
                        }}
                      >
                        {t('settingsPage.preview')}
                      </h2>
                      {draftBoard && (
                        <div className="max-lg:[zoom:0.7]">
                          <MiniPreview
                            board={draftBoard}
                            pieceSet={previewDraft.pieceSet}
                            coordinates={previewDraft.coordinates}
                            highlightStyle={previewDraft.highlightStyle}
                            moveHintStyle={previewDraft.moveHintStyle}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </aside>
              </div>
            )}
            {section !== 'board-pieces' && (
              <div className="max-w-2xl rounded-base border bg-panel p-4">
                <h2 className="mb-1 text-base font-bold">
                  {t(SECTIONS.find((entry) => entry.id === section)!.labelKey)}
                </h2>
                {section === 'gameplay' && (
                  <GameplaySection draft={draft} patch={patch} hover={hover} />
                )}
                {section === 'interface' && (
                  <InterfaceSection draft={draft} patch={patch} hover={hover} />
                )}
                {section === 'sounds' && (
                  <SoundsSection draft={draft} patch={patch} hover={hover} />
                )}
                {section === 'accessibility' && (
                  <AccessibilitySection draft={draft} patch={patch} hover={hover} />
                )}
                {section === 'language' && (
                  <LanguageSection draft={draft} patch={patch} hover={hover} />
                )}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1">
              <Button variant="secondary" size="sm" onClick={reset}>
                {t('settingsPage.resetDefaults')}
              </Button>
              <p className="text-xs text-muted">{t('settingsPage.resetHelp')}</p>
            </div>

            <div
              data-sticky-bar
              className="sticky bottom-0 z-20 -mx-3 mt-4 flex items-center gap-3 border-t bg-page px-3 py-3 sm:mx-0 sm:px-0"
            >
              <span className="text-sm text-muted" role="status" aria-live="polite">
                {dirty
                  ? t(isReset ? 'settingsPage.resetNotice' : 'settingsPage.unsavedChanges')
                  : savedNotice
                    ? t('settingsPage.saved')
                    : ''}
              </span>
              <span className="ml-auto flex shrink-0 gap-2">
                <Button variant="secondary" onClick={cancel}>
                  {t('common.cancel')}
                </Button>
                <Button onClick={save} disabled={!dirty}>
                  {t('settingsPage.save')}
                </Button>
              </span>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
