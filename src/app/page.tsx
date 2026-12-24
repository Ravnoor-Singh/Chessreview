'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Chess } from 'chess.js';
import InputTabs, { type InputTab } from '@/components/input/InputTabs';
import PgnInput from '@/components/input/PgnInput';
import FenInput from '@/components/input/FenInput';
import LinkInput from '@/components/input/LinkInput';
import ChesscomUsernamePrompt from '@/components/input/ChesscomUsernamePrompt';
import RecentGamesPicker from '@/components/input/RecentGamesPicker';
import RecentReviews from '@/components/input/RecentReviews';
import { SELECT_CLASS } from '@/components/settings/controls';
import AppHeader from '@/components/ui/AppHeader';
import Button from '@/components/ui/Button';
import { useModal } from '@/hooks/useModal';
// Lazy: the drawer (and framer-motion, used only by it) stays out of
// First Load JS; it mounts on first open and stays mounted after
// (Round 2, Prompt 6). The SettingsState types stay a type-only
// static import below.
const SettingsDrawer = dynamic(() => import('@/components/ui/SettingsDrawer'), { ssr: false });
// Lazy too, but fetched right after the first paint (see warmUp below), so
// that both still open without a connection.
const ImageInput = dynamic(() => import('@/components/input/ImageInput'), { ssr: false });
const BoardEditor = dynamic(() => import('@/components/input/BoardEditor'), { ssr: false });
import { parsePgn, parseTagSection, splitPgnGames } from '@/parsers/pgn';
import { validateFen } from '@/parsers/fen';
import { detectInput } from '@/parsers/links';
import type { ImportedGameSummary } from '@/lib/types';
import { DEPTH_PRESETS, MAX_PGN_MB } from '@/lib/constants';
import { SAMPLE_PGN } from '@/lib/sampleGame';
import { setPendingReview } from '@/lib/startReview';
import { clearPositionCache } from '@/engine/cache';
import { useSettingsStore } from '@/store/settingsStore';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import type { AnalysisDepth } from '@/lib/types';
import { useMessages } from '@/i18n/useMessages';
import type { MessageKey } from '@/i18n';
import {
  CHESSCOM_USERNAME_STORAGE_KEY,
  getChesscomArchiveMonths,
  importChesscomGame,
  importChesscomUserGames,
  importLichessGame,
  searchChesscomArchiveMonth,
} from '@/lib/importApi';

const DEPTH_MESSAGE_KEY: Record<AnalysisDepth, MessageKey> = {
  quick: 'input.depthQuick',
  standard: 'input.depthStandard',
  deep: 'input.depthDeep',
};

const DEPTH_HELP_KEY: Record<AnalysisDepth, MessageKey> = {
  quick: 'input.depthHelpQuick',
  standard: 'input.depthHelpStandard',
  deep: 'input.depthHelpDeep',
};

const TAB_HELP_KEY: Record<InputTab, MessageKey> = {
  pgn: 'input.helpPgn',
  fen: 'input.helpFen',
  link: 'input.helpLink',
  image: 'input.helpImage',
};

export default function HomePage() {
  const { t, locale } = useMessages();
  const router = useRouter();
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.update);

  const [tab, setTab] = useState<InputTab>('pgn');
  const [pgnText, setPgnText] = useState('');
  const [fenText, setFenText] = useState('');
  const [linkText, setLinkText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [linkFallback, setLinkFallback] = useState<boolean | 'lichess'>(false);
  const [busy, setBusy] = useState(false);
  // Chess.com link import (Round 2, Prompt 2): a pasted game link first
  // asks INLINE for one player's username, then walks that player's
  // monthly archives month by month (progress + cancel below).
  const [pendingLink, setPendingLink] = useState<{ id: string; gameType: 'live' | 'daily' } | null>(
    null,
  );
  const [ccUsername, setCcUsername] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState<string | undefined>(undefined);
  const importRef = useRef<AbortController | null>(null);
  const [picker, setPicker] = useState<ImportedGameSummary[] | null>(null);
  const [multiPgn, setMultiPgn] = useState<{ label: string; pgn: string }[] | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorFen, setEditorFen] = useState(() => new Chess().fen());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const openSettings = useCallback(() => {
    setDrawerMounted(true);
    setSettingsOpen(true);
  }, []);
  const editorRef = useModal(editorOpen, () => setEditorOpen(false));
  const online = useOnlineStatus();
  useEffect(() => {
    // warmUp: ImageInput brings BoardEditor along.
    import('@/components/input/ImageInput').catch(() => undefined);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const goReview = useCallback(
    (pending: { pgn?: string; fen?: string; reviewId?: string }) => {
      setPendingReview(pending);
      router.push('/review');
    },
    [router],
  );

  /** Abort a running import; its late answer is then ignored. */
  const stopImport = () => {
    importRef.current?.abort();
    setBusy(false);
    setSearching(false);
    setSearchProgress(undefined);
  };

  const beginImport = (): AbortSignal => {
    importRef.current?.abort();
    importRef.current = new AbortController();
    setBusy(true);
    setError(undefined);
    setLinkFallback(false);
    return importRef.current.signal;
  };

  /** Everything shown for the previous input stops applying to a new one. */
  const clearResults = () => {
    stopImport();
    setError(undefined);
    setLinkFallback(false);
    setPicker(null);
    setMultiPgn(null);
  };

  const cancelImport = () => {
    stopImport();
    setError(t(searching ? 'input.searchCancelled' : 'input.importCancelled'));
  };

  useEffect(() => () => importRef.current?.abort(), []);

  const startFen = (text: string) => {
    const v = validateFen(text, locale);
    if (v.valid) goReview({ fen: v.fen });
    else setError(v.error);
  };

  const gameLabel = (pgn: string, n: number): string => {
    const tags = parseTagSection(pgn);
    // Exporters write "?" and "????.??.??" for unknown values.
    const known = (key: string) => (/^[?.]*$/.test(tags[key] ?? '') ? undefined : tags[key]);
    const params = {
      white: known('White') ?? t('common.white'),
      black: known('Black') ?? t('common.black'),
      result: known('Result') ?? '*',
      date: known('Date') ?? '',
      n,
    };
    const event = known('Event');
    return event
      ? t('input.gameLabel', { ...params, event: '· ' + event })
      : t('input.gameLabelNoEvent', params);
  };

  const startPgn = (text: string) => {
    setError(undefined);
    const trimmed = text.trim();
    if (!trimmed) {
      setError(t('input.pastePgnOrSample'));
      return;
    }
    if (trimmed.length > MAX_PGN_MB * 1024 * 1024) {
      setError(t('input.pgnTooLarge', { size: MAX_PGN_MB }));
      return;
    }
    // Smart-detect: a URL or FEN pasted into the PGN box still works.
    const detected = detectInput(trimmed);
    if (detected.type === 'fen') {
      startFen(detected.fen);
      return;
    }
    if (detected.type !== 'pgn' && detected.type !== 'unknown') {
      setLinkText(trimmed);
      setTab('link');
      void handleLink(trimmed);
      return;
    }
    // Only the picked game is parsed: one damaged game must not block the
    // others, and parsing hundreds of games would freeze the page.
    const games = splitPgnGames(trimmed.replace(/\r\n?/g, '\n'));
    if (games.length > 1) {
      setMultiPgn(games.map((pgn, i) => ({ label: gameLabel(pgn, i + 1), pgn })));
      return;
    }
    try {
      const [game] = parsePgn(trimmed, locale);
      if (game.moves.length === 0 && !game.isChess960) {
        setError(t('input.noCompleteGame'));
        return;
      }
      // Forward the user's original text, not game.pgn: for a truncated
      // PGN the parser's pgn is the re-serialized valid prefix, and
      // forwarding it would silently drop the parseError (and the review
      // page's "analyze up to move N" recovery offer).
      goReview({ pgn: trimmed });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('input.couldNotParsePgn'));
    }
  };

  const handleLink = async (raw: string) => {
    const detected = detectInput(raw);
    if (detected.type === 'pgn') return startPgn(raw);
    if (detected.type === 'fen') return startFen(detected.fen);
    if (detected.type === 'unknown') return setError(t('input.unrecognizedInput'));
    if (detected.type === 'chesscom-game') {
      // Default flow (Round 2, Prompt 2): official public API only.
      // The API is organized by player, so ask inline for a username
      // (pre-filled from the last successful import, stored locally)
      // instead of calling the flag-gated callback endpoint.
      setPendingLink({ id: detected.id, gameType: detected.gameType });
      setCcUsername((prev) => {
        if (prev) return prev;
        try {
          return window.localStorage.getItem(CHESSCOM_USERNAME_STORAGE_KEY) ?? '';
        } catch {
          return '';
        }
      });
      return;
    }
    const signal = beginImport();
    try {
      if (detected.type === 'lichess') {
        const { pgn } = await importLichessGame(detected.gameId, locale, fetch, signal);
        if (!signal.aborted) goReview({ pgn });
      } else {
        const { username } = detected;
        const games = await importChesscomUserGames(username, locale, fetch, signal);
        if (signal.aborted) return;
        if (games.length > 0) setPicker(games);
        else setError(t('input.noRecentGamesFor', { username }));
      }
    } catch (e) {
      if (signal.aborted) return;
      setError(e instanceof Error ? e.message : t('input.importFailed'));
      setLinkFallback(detected.type === 'lichess' ? 'lichess' : true);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

  /**
   * Fallback order (Round 2, Prompt 2):
   * (a) official archives search, month by month with progress + cancel;
   * (b) the callback endpoint ONLY as the server allows it — it is
   *     flag-gated (CHESSCOM_CALLBACK_ENABLED, default off → 503
   *     NOT_CONFIGURED), in which case we fall through to (c);
   * (c) the "How to get the PGN" help panel with a one-click switch to
   *     the PGN tab. Every failure message names the step that failed
   *     and what to do next.
   */
  const runArchiveSearch = async () => {
    const link = pendingLink;
    const username = ccUsername.trim();
    if (!link || !username || searching) return;
    const signal = beginImport();
    setSearching(true);
    const openGame = (pgn: string) => {
      // Remember the username (this device only) after a SUCCESSFUL
      // import so the next link import is one click.
      try {
        window.localStorage.setItem(CHESSCOM_USERNAME_STORAGE_KEY, username);
      } catch {
        // storage unavailable (private mode) — pre-fill just won't persist
      }
      setPendingLink(null);
      goReview({ pgn });
    };
    try {
      const months = await getChesscomArchiveMonths(username, locale, fetch, signal);
      if (signal.aborted) return;
      if (months.length === 0) {
        setError(t('input.archiveSearchEmpty', { username }));
        setLinkFallback(true);
        return;
      }
      for (const [i, m] of months.entries()) {
        const month = `${m.year}-${String(m.month).padStart(2, '0')}`;
        setSearchProgress(t('input.searchingMonth', { month, n: i + 1, total: months.length }));
        const result = await searchChesscomArchiveMonth(
          username,
          link.id,
          link.gameType,
          m.year,
          m.month,
          locale,
          fetch,
          signal,
        );
        if (signal.aborted) return;
        if (result.found && result.pgn) {
          openGame(result.pgn);
          return;
        }
      }
      // (b) callback path — only succeeds when the server flag enables it.
      try {
        const { pgn } = await importChesscomGame(link.id, link.gameType, locale, fetch, signal);
        if (!signal.aborted) openGame(pgn);
        return;
      } catch {
        // Flag off (NOT_CONFIGURED) or callback failed: fall through to
        // the archive-search result message + (c) the PGN help panel.
      }
      if (signal.aborted) return;
      setError(t('input.archiveSearchNotFound', { username }));
      setLinkFallback(true);
    } catch (e) {
      if (signal.aborted) return;
      setError(t('input.archiveSearchFailed', { message: e instanceof Error ? e.message : '' }));
      setLinkFallback(true);
    } finally {
      if (!signal.aborted) stopImport();
    }
  };

  const editPgn = (text: string) => {
    setPgnText(text);
    clearResults();
  };

  const onReviewClick = () => {
    clearResults();
    if (tab === 'pgn') startPgn(pgnText);
    else if (tab === 'fen') startFen(fenText);
    else if (tab === 'link') void handleLink(linkText.trim());
  };

  // The Image tab and the chess.com username step have their own main button.
  const showReview = tab !== 'image' && !(tab === 'link' && pendingLink);

  return (
    <div className="min-h-screen bg-page text-ink">
      <AppHeader className="max-w-6xl" onOpenSettings={openSettings} />

      <main className="mx-auto max-w-3xl px-3 pb-12 pt-3 sm:px-4 sm:pt-6">
        <h1 className="text-balance text-center text-2xl font-extrabold sm:text-3xl">
          {t('input.heroTitlePrefix')}{' '}
          <span className="text-accent">{t('input.heroTitleAccent')}</span>
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-pretty text-center text-sm text-muted">
          {t('input.heroSubtitle')}
        </p>

        <section
          className="mt-5 rounded-base bg-panel p-3 shadow-lg sm:mt-6 sm:p-5"
          aria-label={t('input.gameInputLabel')}
        >
          <InputTabs
            tab={tab}
            onChange={(t) => {
              setTab(t);
              setPendingLink(null);
              clearResults();
            }}
          />
          <div
            id="input-panel"
            role="tabpanel"
            aria-labelledby={`input-tab-${tab}`}
            className="mt-3"
          >
            <p className="mb-3 text-sm text-muted">{t(TAB_HELP_KEY[tab])}</p>
            {tab === 'pgn' && (
              <PgnInput
                value={pgnText}
                onChange={editPgn}
                onFile={editPgn}
                onSample={() => editPgn(SAMPLE_PGN)}
                error={error}
              />
            )}
            {tab === 'fen' && (
              <FenInput
                value={fenText}
                onChange={(text) => {
                  setFenText(text);
                  clearResults();
                }}
                error={error}
                onOpenEditor={() => {
                  setEditorFen(fenText.trim() || new Chess().fen());
                  setEditorOpen(true);
                }}
              />
            )}
            {tab === 'link' && (
              <>
                <LinkInput
                  value={linkText}
                  onChange={(v) => {
                    setLinkText(v);
                    setPendingLink(null);
                    clearResults();
                  }}
                  error={error}
                  offline={!online}
                  hint={t('input.linkHintShort')}
                  showFallback={linkFallback}
                  onSwitchToPgn={() => {
                    clearResults();
                    setPendingLink(null);
                    setTab('pgn');
                  }}
                />
                {pendingLink && (
                  <ChesscomUsernamePrompt
                    username={ccUsername}
                    onUsernameChange={setCcUsername}
                    onSearch={() => void runArchiveSearch()}
                    searching={searching}
                    progress={searchProgress}
                    onCancel={cancelImport}
                  />
                )}
              </>
            )}
            {tab === 'image' && (
              <ImageInput
                onOpenEditor={() => {
                  setEditorFen(new Chess().fen());
                  setEditorOpen(true);
                }}
                onAnalyzeFen={(fen) => goReview({ fen })}
              />
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t pt-4">
            <div className="min-w-0 flex-1 basis-60">
              <label className="block text-sm font-semibold" htmlFor="depth-select">
                {t('input.analysisDepth')}
              </label>
              <select
                id="depth-select"
                aria-describedby="depth-help"
                className={`mt-1.5 ${SELECT_CLASS}`}
                value={settings.depth}
                onChange={(e) => updateSettings({ depth: e.target.value as AnalysisDepth })}
              >
                {(Object.keys(DEPTH_PRESETS) as AnalysisDepth[]).map((k) => (
                  <option key={k} value={k}>
                    {t(DEPTH_MESSAGE_KEY[k])}
                  </option>
                ))}
              </select>
              <p id="depth-help" className="mt-1.5 text-xs leading-relaxed text-muted">
                {t(DEPTH_HELP_KEY[settings.depth])}
              </p>
            </div>
            {showReview && (
              <div className="flex items-center gap-3 max-sm:w-full">
                {busy && (
                  <>
                    <span role="status" className="text-sm text-muted">
                      {t('input.importing')}
                    </span>
                    <Button variant="secondary" size="lg" onClick={cancelImport}>
                      {t('common.cancel')}
                    </Button>
                  </>
                )}
                <Button
                  size="lg"
                  className="flex-1 sm:px-10"
                  loading={busy}
                  onClick={onReviewClick}
                >
                  {t('input.review')}
                </Button>
              </div>
            )}
          </div>

          {multiPgn && (
            <div className="mt-4 rounded-base border bg-panel2 p-3">
              <p className="mb-2 text-sm font-semibold">
                {t('input.multiGames', { count: multiPgn.length })}
              </p>
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {multiPgn.map((g, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      className="w-full rounded px-2 py-2 text-left text-sm hover:bg-hover"
                      onClick={() => startPgn(g.pgn)}
                    >
                      {g.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {picker && <RecentGamesPicker games={picker} onPick={(g) => goReview({ pgn: g.pgn })} />}
        </section>

        <RecentReviews onOpen={(reviewId) => goReview({ reviewId })} />

        <footer className="mt-8 text-center text-xs leading-relaxed text-muted">
          <p>{t('input.footerCredits')}</p>
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center px-2 font-semibold underline"
          >
            {t('help.privacyLink')}
          </Link>
        </footer>
      </main>

      {editorOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-2 sm:p-4">
          <div
            ref={editorRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t('editor.title')}
            className="max-h-[96dvh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-base bg-panel p-3 shadow-2xl outline-none sm:p-4"
          >
            <BoardEditor
              initialFen={editorFen}
              onDone={(fen) => {
                setEditorOpen(false);
                goReview({ fen });
              }}
              onCancel={() => setEditorOpen(false)}
            />
          </div>
        </div>
      )}

      {drawerMounted && (
        <SettingsDrawer
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onChange={updateSettings}
          onClearCache={() => {
            void clearPositionCache();
          }}
        />
      )}
    </div>
  );
}
