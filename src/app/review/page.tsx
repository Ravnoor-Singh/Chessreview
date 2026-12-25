'use client';

import dynamic from 'next/dynamic';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Chess } from 'chess.js';
import { Board } from '@/components/board/Board';
import type { ArrowDef } from '@/components/board/Arrows';
import { EvalBar } from '@/components/eval/EvalBar';
import { EvalGraph } from '@/components/eval/EvalGraph';
import SummaryTable from '@/components/review/SummaryTable';
import TerminationBanner from '@/components/review/TerminationBanner';
import type { ParsedGameWithPgn } from '@/store/gameStore';
import StatisticsPanel from '@/components/review/StatisticsPanel';
import EplChart from '@/components/review/EplChart';
import { ClassBadge } from '@/components/board/SquareBadge';
import EngineLines, { sideToMove } from '@/components/engine/EngineLines';
import EngineControls from '@/components/engine/EngineControls';
import MoveList from '@/components/moves/MoveList';
import VariationTree from '@/components/moves/VariationTree';
import Button from '@/components/ui/Button';
import MessagePage from '@/components/ui/MessagePage';
import AppHeader from '@/components/ui/AppHeader';
import Icon, { type IconName } from '@/components/ui/Icon';
import { Disclosure, SELECT_CLASS, tabClass } from '@/components/settings/controls';
// Lazy: the drawer (and framer-motion, used only by it) stays out of
// First Load JS; it mounts on first open and stays mounted after
// (Round 2, Prompt 6). The SettingsState types stay a type-only
// static import below.
const SettingsDrawer = dynamic(() => import('@/components/ui/SettingsDrawer'), { ssr: false });
import { ToastViewport, type ToastItem } from '@/components/ui/Toast';
import { currentFen, findNode, useGameStore, variationPgn } from '@/store/gameStore';
import { useAnalysisStore } from '@/store/analysisStore';
import { useSettingsStore } from '@/store/settingsStore';
import {
  cancelEngineLoad,
  getEngineClient,
  createEnginePool,
  stopEngine,
  useEngine,
} from '@/hooks/useEngine';
import { estimateRemainingMs, formatEta } from '@/engine/progress';
import { formatFileSize } from '@/engine/engineManifest';
import { useKeyboard } from '@/hooks/useKeyboard';
import { useSound, soundForMove } from '@/hooks/useSound';
import { analyzeGame, LiveSession, terminalEval } from '@/engine/analyzer';
import { canReuseReview, getReview, saveReview } from '@/engine/cache';
import { requestPersistentStorage } from '@/lib/storage';
import { bookContinuations, loadOpeningIndex, type BookContinuation } from '@/analysis/openings';
import { formatPlayerClock, parseTimeControl } from '@/lib/clocks';
import { formatWdl, wdlToWhitePercentages } from '@/lib/wdl';
import { parsePgn } from '@/parsers/pgn';
import { openPendingReview, setPendingReview } from '@/lib/startReview';
import {
  pgnFromShareHash,
  buildAnnotatedPgn,
  shareUrlForPgn,
  copyText,
  downloadText,
} from '@/lib/export';
import type { EnginePool } from '@/engine/pool';
import { DEPTH_PRESETS } from '@/lib/constants';
import type { AnalysisDepth, EngineLine, MoveClass, PlyAnalysis } from '@/lib/types';
import { retryVerdict } from '@/analysis/retry';
import { scoreToWhiteCp, winProb } from '@/analysis/winProbability';
import { averageAchievedDepth } from '@/analysis/depthStats';
import { performanceEstimateNote, withAverageLoss } from '@/analysis/rating';
import { plyFeedback } from '@/analysis/feedback';
import { reportProblem } from '@/lib/problems';
import { EngineIntegrityError, EngineLoadError, formatEngineError } from '@/engine/engineErrors';
import { formatEval, moveNumberOf } from '@/lib/format';
import { capturedPieces } from '@/lib/material';
import { pieceSrc } from '@/lib/pieces';
import { hashString } from '@/lib/format';
import { useMessages } from '@/i18n/useMessages';
import { classificationLabel, classificationPhrase, performanceBandLabel } from '@/i18n/helpers';
import { ensureDictionary, isDictionaryLoaded, t as translate, type MessageKey } from '@/i18n';

const BUILD_MESSAGE_KEY: Record<'multi' | 'single' | 'lite', MessageKey> = {
  multi: 'pwa.buildFull',
  single: 'pwa.buildSingle',
  lite: 'pwa.buildLite',
};

const RETRY_TEXT = {
  waiting: ['review.retryWeak', 'text-muted'],
  best: ['review.retryBest', 'font-semibold text-accent'],
  better: ['review.retryBetter', 'font-semibold text-accent'],
  again: ['review.retryAgain', 'font-semibold text-warn'],
} as const;

const CRITICAL: ReadonlySet<MoveClass> = new Set([
  'brilliant',
  'great',
  'mistake',
  'blunder',
  'miss',
]);

const PRESET_MESSAGE_KEY: Record<string, MessageKey> = {
  quick: 'review.presetQuick',
  standard: 'review.presetStandard',
  deep: 'review.presetDeep',
};

/** Original flat-style coach avatar (not chess.com artwork). */
function CoachAvatar({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0" aria-hidden>
      <rect width="64" height="64" rx="10" fill="#4a6fa5" />
      <circle cx="32" cy="70" r="20" fill="#7c4a2d" />
      <circle cx="32" cy="30" r="14" fill="#c68642" />
      <path
        d="M18 30c0-10 6-16 14-16s14 6 14 16c0 2-1 3-2 3-1-6-3-9-6-11-4 2-9 2-13 0-3 2-5 5-6 11-1 0-2-1-2-3z"
        fill="#22201d"
      />
      <circle cx="27" cy="31" r="1.8" fill="#22201d" />
      <circle cx="37" cy="31" r="1.8" fill="#22201d" />
      <path
        d="M27 38c2 2.4 8 2.4 10 0"
        stroke="#22201d"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
      />
      <rect
        x="23"
        y="24"
        width="8"
        height="4.6"
        rx="2.3"
        fill="none"
        stroke="#22201d"
        strokeWidth="1.3"
      />
      <rect
        x="33"
        y="24"
        width="8"
        height="4.6"
        rx="2.3"
        fill="none"
        stroke="#22201d"
        strokeWidth="1.3"
      />
    </svg>
  );
}

/** The coach's speech bubble, with its tail towards the avatar. */
function CoachBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-w-0 flex-1 rounded-xl bg-panel2 px-3.5 py-3 text-ink">
      <span
        aria-hidden
        className="absolute -left-[7px] top-6 h-4 w-4 rotate-45 rounded-[3px] bg-panel2"
      />
      {children}
    </div>
  );
}

/** The number of the last readable move, for example 12 after 12. Nf3 and after 12... Nf6. */
function lastMoveNumber(game: ParsedGameWithPgn): number {
  const [, turn, , , , next] = game.fens[game.fens.length - 1].split(' ');
  return Number(next) - (turn === 'w' ? 1 : 0);
}

function evalOfLines(
  fen: string,
  lines: EngineLine[],
): { wp: number; text: string; mate: number | undefined } {
  const top = lines[0];
  if (!top) return { wp: 50, text: '0.0', mate: undefined };
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const w = scoreToWhiteCp(top.scoreCp, top.scoreMate, turn);
  return {
    wp: w.mate !== undefined ? (w.mate >= 0 ? 100 : 0) : winProb(w.evalWhiteCp),
    text: formatEval(w.evalWhiteCp, w.mate),
    mate: w.mate,
  };
}

function PlayerBar({
  name,
  elo,
  fen,
  color,
  clockMs,
  active,
}: {
  name: string;
  elo?: string;
  fen: string;
  color: 'w' | 'b';
  clockMs?: number;
  active: boolean;
}) {
  const { t } = useMessages();
  const pieceSet = useSettingsStore((s) => s.settings.pieceSet);
  const cap = capturedPieces(fen);
  const taken = color === 'w' ? cap.byWhite : cap.byBlack;
  const diff = color === 'w' ? cap.diff : -cap.diff;
  return (
    <div
      className="flex items-center gap-2 px-1 py-1.5"
      aria-label={t('review.playerBar', { name })}
    >
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ring-1 ring-line ${
          color === 'w' ? 'bg-white text-black' : 'bg-black text-white'
        }`}
        aria-hidden
      >
        {name.charAt(0).toUpperCase() || '?'}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        {name}
        {elo ? <span className="ml-1 font-normal text-muted">({elo})</span> : null}
      </span>
      <span className="flex shrink-0 items-center" aria-hidden>
        {taken.map((p, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={pieceSrc(pieceSet, `${color === 'w' ? 'b' : 'w'}${p.toUpperCase()}`)}
            alt=""
            // Pieces of one kind overlap, a new kind starts after a gap. The
            // outline keeps black pieces visible on a dark page.
            className={`h-5 w-5 [filter:drop-shadow(0_0_0.5px_var(--text))_drop-shadow(0_0_0.5px_var(--text))_drop-shadow(0_0_0.5px_var(--text))] ${
              i === 0 ? '' : taken[i - 1] === p ? '-ml-2.5' : '-ml-0.5'
            }`}
            draggable={false}
          />
        ))}
        {diff > 0 && <span className="ml-1 text-xs font-semibold">+{diff}</span>}
      </span>
      {diff > 0 && <span className="sr-only">{t('review.materialLead', { count: diff })}</span>}
      {clockMs !== undefined && (
        <span
          className={`rounded px-2 py-0.5 font-mono text-sm ${active ? 'bg-panel font-bold ring-1 ring-line' : 'text-muted'}`}
          aria-label={t('review.clockLabel', { time: formatPlayerClock(clockMs) })}
        >
          {formatPlayerClock(clockMs)}
        </span>
      )}
    </div>
  );
}

function ReviewInner() {
  const { t, locale, messages, formatDecimal1 } = useMessages();
  const router = useRouter();
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.update);
  const { play } = useSound();

  const parsed = useGameStore((s) => s.parsed);
  const review = useGameStore((s) => s.review);
  const partialPlies = useGameStore((s) => s.partialPlies);
  const analyzing = useGameStore((s) => s.analyzing);
  const progress = useGameStore((s) => s.progress);
  const currentPly = useGameStore((s) => s.currentPly);
  const orientation = useGameStore((s) => s.orientation);
  const filterClass = useGameStore((s) => s.filterClass);
  const explore = useGameStore((s) => s.explore);
  const variations = useGameStore((s) => s.variations);
  const retry = useGameStore((s) => s.retry);
  const previewUci = useGameStore((s) => s.previewUci);
  const engineName = useAnalysisStore((s) => s.engineName);
  const engineMode = useAnalysisStore((s) => s.engineMode);
  const engineBuildFile = useAnalysisStore((s) => s.engineBuildFile);
  const engineWasmSize = useAnalysisStore((s) => s.engineWasmSize);
  const engineVersion = useAnalysisStore((s) => s.engineVersion);
  const liveLines = useAnalysisStore((s) => s.liveLines);
  const liveDepth = useAnalysisStore((s) => s.liveDepth);
  const liveThinking = useAnalysisStore((s) => s.liveThinking);
  const liveFen = useAnalysisStore((s) => s.liveFen);
  const showBestArrow = useAnalysisStore((s) => s.showBestArrow);
  // Arrows can also be off as a setting.
  const bestArrowShown = settings.showArrows && showBestArrow;
  const engineEnabled = useAnalysisStore((s) => s.engineEnabled);

  const [deepResult, setDeepResult] = useState<{
    fen: string;
    lines: EngineLine[];
    depth: number;
  } | null>(null);
  const [deepBusy, setDeepBusy] = useState(false);
  const [positionMode, setPositionMode] = useState(false);
  const [analysisStopped, setAnalysisStopped] = useState(false);
  // A finished review already carries its engine lines.
  const engineNeeded = engineEnabled && (positionMode || !!explore);
  const {
    ready: engineReady,
    error: engineError,
    cancelled: engineLoadCancelled,
    loadProgress,
    loadBytes,
  } = useEngine(engineNeeded);
  const [panelMode, setPanelMode] = useState<'summary' | 'review'>('summary');
  const [explainOpen, setExplainOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const openSettings = useCallback(() => {
    setDrawerMounted(true);
    setSettingsOpen(true);
  }, []);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [blocked960, setBlocked960] = useState(false);
  const [recoveryGame, setRecoveryGame] = useState<ParsedGameWithPgn | null>(null);
  const [analyzeLimit, setAnalyzeLimit] = useState<number | undefined>(undefined);
  const analyzeParsedRef = useRef<
    ((game: ParsedGameWithPgn, limit?: number) => Promise<void>) | null
  >(null);
  const runAnalysisRef = useRef<((pgn: string) => Promise<void>) | null>(null);
  const tokenRef = useRef({ cancelled: false });
  const analysisStartRef = useRef<number>(0);
  const liveRef = useRef<LiveSession | null>(null);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);
  const poolRef = useRef<EnginePool | null>(null);

  const toast = useCallback((message: string, kind: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400);
  }, []);

  // A fresh review always opens on the summary screen (chess.com flow).
  const reviewId = review?.id;
  useEffect(() => {
    if (reviewId) {
      setPanelMode('summary');
      setExplainOpen(false);
      setDeepResult(null);
    }
  }, [reviewId]);

  const plies: PlyAnalysis[] = review?.plies ?? partialPlies;
  const goToPly = useGameStore((s) => s.goToPly);
  const displayFen = useGameStore((s) => currentFen(s));
  // The position under review. A previewed line only changes the board: the
  // engine panel it was clicked in stays as it is.
  const baseFen = useGameStore((s) => currentFen({ ...s, previewUci: null }));
  const exploring = !!explore;
  const currentPlyData: PlyAnalysis | null =
    !exploring && plies[currentPly] ? plies[currentPly] : null;
  const coachText = useMemo(
    () =>
      currentPlyData && plies[currentPly - 1]
        ? plyFeedback(plies[currentPly - 1], currentPlyData, locale)
        : '',
    // `messages`: the sentence changes when the dictionary arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plies, currentPly, currentPlyData, locale, messages],
  );

  // "Start Review", "Finish" and the chart bars disappear with their view. Focus
  // then goes to the switch that names the new one, not back to the page's top.
  const viewSwitchRef = useRef<HTMLDivElement>(null);
  const shownMode = useRef(panelMode);
  useEffect(() => {
    if (shownMode.current === panelMode) return;
    shownMode.current = panelMode;
    if (document.activeElement !== document.body) return;
    viewSwitchRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.focus({ preventScroll: true });
  }, [panelMode]);

  // ----- Load pending input + run analysis ---------------------------------
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const store = useGameStore.getState();

    const analyzeParsed = async (game: ParsedGameWithPgn, limit?: number) => {
      const { depth: presetName, multiPv, classification } = useSettingsStore.getState().settings;
      const preset = DEPTH_PRESETS[presetName];
      const profile = classification ?? 'balanced';
      // Instant reopen from a saved review (full-game runs only).
      const saved =
        limit === undefined
          ? await getReview(hashString(game.pgn)).catch(() => undefined)
          : undefined;
      if (!mountedRef.current) return;
      // One run at a time: this one replaces any other.
      tokenRef.current.cancelled = true;
      poolRef.current?.terminate();
      if (saved && canReuseReview(saved, game, { depth: preset.depth, multiPv, profile })) {
        store.setReview(saved);
        store.setAnalyzing(false);
        return;
      }
      setAnalysisStopped(false);
      store.setReview(null);
      store.setAnalyzing(true);
      // This run's own token: tokenRef moves on when another run starts.
      const token = { cancelled: false };
      tokenRef.current = token;
      analysisStartRef.current = Date.now();
      let pool: EnginePool | null = null;
      try {
        const client = await getEngineClient();
        let openingIndex = null;
        try {
          openingIndex = await loadOpeningIndex();
        } catch {
          openingIndex = null;
        }
        const engineModeNow = useAnalysisStore.getState().engineMode;
        // Single/lite mode analyzes through a parallel pool; multi-thread
        // mode uses exactly one client (null pool).
        pool = createEnginePool(engineModeNow);
        poolRef.current = pool;
        const result = await analyzeGame(
          client,
          game,
          { name: useAnalysisStore.getState().engineName, mode: engineModeNow },
          {
            depth: preset.depth,
            movetimeMs: preset.movetimeMs,
            multiPv,
            openingIndex,
            token,
            presetName,
            classificationProfile: profile,
            locale: useSettingsStore.getState().settings.locale ?? 'en',
            engineVersion: useAnalysisStore.getState().engineVersion,
            pool,
            maxPlies: limit,
            onProgress: (p, done, total) => {
              if (!token.cancelled) useGameStore.getState().setPartialPlies(p, done, total);
            },
          },
        );
        if (result && !token.cancelled) {
          store.setReview(result);
          // A review of the first moves only must not replace the whole game's.
          if (result.plies.length === game.fens.length) {
            saveReview(result).then(
              // Asks the browser not to evict saved reviews under storage pressure.
              () => requestPersistentStorage(),
              () => toast(t('errors.reviewNotSaved'), 'error'),
            );
          }
          play('end');
          // It crashed, but the rest of the pool finished the game: the panel needs a new one.
          if (useAnalysisStore.getState().engineError) getEngineClient().catch(() => {});
        }
      } catch (e) {
        if (!token.cancelled) {
          reportProblem('engine/analysis', e);
          // Engine failures arrive as structured errors and are localized
          // here; any other message is a technical detail in English.
          const failed = t('review.analysisFailed');
          const detail = formatEngineError(useSettingsStore.getState().settings.locale ?? 'en', e);
          setLoadError(
            detail === failed || e instanceof EngineLoadError || e instanceof EngineIntegrityError
              ? detail
              : `${failed} (${detail})`,
          );
        }
      } finally {
        pool?.terminate();
        if (!token.cancelled) store.setAnalyzing(false);
      }
    };
    analyzeParsedRef.current = analyzeParsed;

    const runAnalysis = async (pgn: string) => {
      let games;
      try {
        games = parsePgn(pgn, locale);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : t('review.couldNotParsePgn'));
        return;
      }
      if (games.length === 0) {
        setLoadError(t('review.noGameFound'));
        return;
      }
      const game = games[0];
      store.loadParsed(game);
      // Chess960 is never analyzed as standard chess (see docs/ANALYSIS.md).
      if (game.isChess960) {
        setBlocked960(true);
        return;
      }
      // Truncated/corrupt PGN: offer the valid prefix before analyzing.
      if (game.parseError) {
        setRecoveryGame(game);
        return;
      }
      await analyzeParsed(game);
    };
    runAnalysisRef.current = runAnalysis;

    const start = () => {
      // A shared link wins over the game this tab showed before.
      const hashPgn = pgnFromShareHash(window.location.hash);
      const pending = hashPgn ? null : openPendingReview();
      // Randomize after every game (Themes & Presets): a freshly submitted
      // game (PGN/FEN/share link — not a saved review being reopened) gets
      // a random theme combination when the user opted in.
      if (hashPgn || (!pending?.reopened && (pending?.pgn || pending?.fen))) {
        const current = useSettingsStore.getState().settings;
        if (current.randomizeThemesAfterGame) {
          // Lazy chunk: the preset registry stays out of First Load JS.
          void import('@/themes/presets').then(({ randomSelection }) => {
            useSettingsStore.getState().update(randomSelection());
          });
        }
      }
      if (pending?.reviewId) {
        getReview(pending.reviewId).then(
          (r) => {
            if (!r) {
              setLoadError(t('review.savedReviewNotFound'));
              return;
            }
            try {
              const games = parsePgn(r.pgn, locale);
              if (games.length > 0) store.loadParsed(games[0]);
            } catch {
              // review still displays without parsed data
            }
            store.setReview(withAverageLoss(r));
          },
          () => setLoadError(t('errors.savedDataUnreadable')),
        );
      } else if (pending?.pgn) {
        void runAnalysis(pending.pgn);
      } else if (pending?.fen) {
        setPositionMode(true);
        store.loadParsed({
          headers: {
            Event: t('review.positionEvent'),
            White: t('common.white'),
            Black: t('common.black'),
            Result: '*',
          },
          moves: [],
          fens: [pending.fen],
          startFen: pending.fen,
          clocksMs: [],
          result: '*',
          pgn: '',
        });
      } else if (hashPgn) {
        void runAnalysis(hashPgn);
      } else {
        setLoadError(t('review.noGameProvided'));
      }
    };
    // Player names and errors are kept as text: wait for the chosen language.
    if (isDictionaryLoaded(locale)) start();
    else void ensureDictionary(locale).then(() => mountedRef.current && start());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Separate from the effect above, which runs once even under StrictMode.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      tokenRef.current.cancelled = true;
      stopEngine();
      poolRef.current?.terminate();
      liveRef.current?.stop();
      useGameStore.getState().setAnalyzing(false);
    };
  }, []);

  // ----- Live analysis for explored / custom positions ----------------------
  const mainLineFen = useMemo(() => {
    if (exploring || positionMode) return null;
    return plies[currentPly]?.fen ?? null;
  }, [exploring, positionMode, plies, currentPly]);

  useEffect(() => {
    const store = useAnalysisStore.getState();
    if (!engineEnabled || analyzing || !engineReady) {
      store.setLiveThinking(false);
      return;
    }
    if (mainLineFen && baseFen === mainLineFen) {
      store.clearLive();
      return;
    }
    let cancelled = false;
    store.setLiveThinking(true);
    const t = setTimeout(() => {
      void (async () => {
        const client = await getEngineClient();
        if (cancelled) return;
        const session = new LiveSession(client);
        liveRef.current = session;
        let drawnAt = -Infinity;
        const lines = await session.start(baseFen, settings.multiPv, (l, d, nps) => {
          // The engine reports far more often than anybody can read.
          if (cancelled || performance.now() - drawnAt < 150) return;
          drawnAt = performance.now();
          useAnalysisStore.getState().setLive(baseFen, l, d, nps);
        });
        if (!cancelled) {
          useAnalysisStore
            .getState()
            .setLive(baseFen, lines, lines[0]?.depth ?? 0, lines[0]?.nps ?? 0);
          useAnalysisStore.getState().setLiveThinking(false);
        }
        // A crash is already in the store (engineError) and shown from there.
      })().catch(() => useAnalysisStore.getState().setLiveThinking(false));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
      liveRef.current?.stop();
      useAnalysisStore.getState().setLiveThinking(false);
    };
  }, [baseFen, mainLineFen, engineEnabled, analyzing, engineReady, settings.multiPv]);

  // ----- Derived display data ------------------------------------------------
  const isLivePosition =
    exploring || positionMode || (!!liveFen && liveFen === baseFen && liveLines.length > 0);
  // A per-move deeper re-analysis (fixed depth 24) of the current
  // main-line position, when present, replaces the review's own lines.
  const deepForCurrent =
    deepResult && deepResult.fen === baseFen && !exploring && !positionMode ? deepResult : null;
  const shownLines: EngineLine[] = useMemo(
    () =>
      deepForCurrent
        ? deepForCurrent.lines
        : isLivePosition
          ? liveFen === baseFen // else they belong to the position before
            ? liveLines
            : []
          : (currentPlyData?.lines ?? []),
    [deepForCurrent, isLivePosition, liveFen, baseFen, liveLines, currentPlyData],
  );
  const shownDepth = deepForCurrent
    ? deepForCurrent.depth
    : isLivePosition
      ? liveDepth
      : (currentPlyData?.depth ?? 0);

  // White-perspective WDL label for the EvalBar tooltip (Prompt 6): from
  // the current position's top engine line; undefined when it has no WDL.
  const wdlText = useMemo(() => {
    const top = shownLines[0];
    if (!top?.wdl) return undefined;
    const pct = wdlToWhitePercentages(top.wdl, sideToMove(baseFen));
    return pct ? formatWdl(pct, locale) : undefined;
  }, [shownLines, baseFen, locale]);

  // Book continuations at the position where the game left the book.
  const [continuations, setContinuations] = useState<BookContinuation[] | null>(null);
  const openingForContinuations = review?.opening;
  useEffect(() => {
    if (
      !openingForContinuations?.leftBookAtPly ||
      openingForContinuations.sequenceSan.length === 0
    ) {
      setContinuations(null);
      return;
    }
    let cancelled = false;
    loadOpeningIndex().then(
      (index) => {
        if (!cancelled)
          setContinuations(bookContinuations(openingForContinuations.sequenceSan, index));
      },
      () => undefined, // the rest of the summary does not need them
    );
    return () => {
      cancelled = true;
    };
  }, [openingForContinuations]);

  const evalDisplay = useMemo(() => {
    if (isLivePosition) {
      const over = terminalEval(baseFen);
      if (over) {
        const wp = winProb(over.evalWhiteCp);
        const text = over.mate === undefined ? '0.0' : wp > 50 ? '1-0' : '0-1';
        return { wp, text, mate: over.mate };
      }
      // Until the first line arrives, the evaluation of the position before stays.
      return evalOfLines(liveFen ?? baseFen, liveLines);
    }
    if (currentPlyData) {
      return {
        wp: currentPlyData.winProbWhite,
        text:
          currentPlyData.ply === plies.length - 1 && parsed?.result && parsed.result !== '*'
            ? currentPlyData.mate === 0
              ? parsed.result
              : formatEval(currentPlyData.evalWhiteCp, currentPlyData.mate)
            : formatEval(currentPlyData.evalWhiteCp, currentPlyData.mate),
        mate: currentPlyData.mate,
      };
    }
    return { wp: 50, text: '0.0', mate: undefined };
  }, [isLivePosition, baseFen, liveFen, liveLines, currentPlyData, plies.length, parsed?.result]);

  const arrows: ArrowDef[] = useMemo(() => {
    if (retry && !previewUci) return [];
    if (!bestArrowShown) return [];
    const out: ArrowDef[] = [];
    if (!exploring && !positionMode && (retry || currentPly >= 1)) {
      const prev = plies[retry ? retry.basePly : currentPly - 1];
      const best = prev?.lines[0]?.pv[0];
      if (best)
        out.push({ from: best.slice(0, 2), to: best.slice(2, 4), color: '#81b64c', width: 0.32 });
    } else {
      const best = shownLines[0]?.pv[0];
      if (best)
        out.push({ from: best.slice(0, 2), to: best.slice(2, 4), color: '#81b64c', width: 0.32 });
      const second = shownLines[1]?.pv[0];
      if (second)
        out.push({
          from: second.slice(0, 2),
          to: second.slice(2, 4),
          color: '#81b64c',
          width: 0.16,
          opacity: 0.45,
        });
    }
    return out;
  }, [bestArrowShown, retry, previewUci, exploring, positionMode, currentPly, plies, shownLines]);

  const badge = useMemo(() => {
    if (exploring || !currentPlyData?.classification || !currentPlyData.uci) return null;
    return {
      square: currentPlyData.uci.slice(2, 4),
      classification: currentPlyData.classification,
      reason: currentPlyData.reason,
    };
  }, [exploring, currentPlyData]);

  const lastMove = useMemo(() => {
    if (previewUci && previewUci.length > 0) {
      const last = previewUci[previewUci.length - 1];
      return { from: last.slice(0, 2), to: last.slice(2, 4) };
    }
    if (exploring && explore && explore.chain.length > 0) {
      let node = variations.find((v) => v.id === explore.chain[0]);
      for (const id of explore.chain.slice(1)) node = node?.children.find((c) => c.id === id);
      if (node) return { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) };
      return null;
    }
    if (currentPlyData?.uci) {
      return { from: currentPlyData.uci.slice(0, 2), to: currentPlyData.uci.slice(2, 4) };
    }
    return null;
  }, [previewUci, exploring, explore, variations, currentPlyData]);

  // ----- Sounds on navigation -------------------------------------------------
  const prevPlyRef = useRef(currentPly);
  useEffect(() => {
    if (prevPlyRef.current !== currentPly) {
      prevPlyRef.current = currentPly;
      const ply = plies[currentPly];
      if (ply?.san) {
        const chess = new Chess(ply.fen);
        play(
          soundForMove(ply.san, {
            capture: ply.san.includes('x'),
            castle: ply.san.startsWith('O-O'),
            promotion: ply.san.includes('='),
            check: ply.san.includes('+') || ply.san.includes('#'),
            gameEnd: chess.isCheckmate() || chess.isStalemate() || chess.isDraw(),
          }),
        );
      }
    }
  }, [currentPly, plies, play]);

  // ----- Actions ---------------------------------------------------------------
  const store = useGameStore;

  const onUserMove = useCallback(
    (uci: string): boolean => {
      const s = store.getState();
      if (s.retry) {
        const verdict = retryVerdict(s.review?.plies[s.currentPly]?.lines ?? [], uci);
        s.setRetry({ ...s.retry, verdict });
        play(verdict === 'again' ? 'illegal' : 'move');
        return true;
      }
      const ok = s.playUserMove(uci);
      if (ok) play('move');
      return ok;
    },
    [play, store],
  );

  const nextCritical = useCallback(
    (dir: 1 | -1) => {
      const s = store.getState();
      const list = s.review?.plies ?? s.partialPlies;
      let p = s.currentPly + dir;
      while (p >= 1 && p < list.length) {
        const c = list[p].classification;
        if (c && CRITICAL.has(c)) {
          s.goToPly(p);
          return;
        }
        p += dir;
      }
    },
    [store],
  );

  const stepClass = useCallback(
    (dir: 1 | -1) => {
      const s = store.getState();
      const fc = s.filterClass;
      if (!fc) return;
      const list = s.review?.plies ?? s.partialPlies;
      let p = s.currentPly + dir;
      while (p >= 1 && p < list.length) {
        if (list[p].classification === fc) {
          s.goToPly(p);
          return;
        }
        p += dir;
      }
    },
    [store],
  );

  const startRetry = useCallback(() => {
    const s = store.getState();
    if (currentPly < 1) return;
    s.setRetry({ basePly: currentPly - 1, verdict: 'waiting' });
    s.goToPly(currentPly - 1);
  }, [currentPly, store]);

  const setBestArrow = useCallback(
    (on: boolean) => {
      useAnalysisStore.getState().setShowBestArrow(on);
      if (on) updateSettings({ showArrows: true });
    },
    [updateSettings],
  );

  const keyboardMap = useMemo(
    () => ({
      ArrowLeft: () => store.getState().step(-1),
      ArrowRight: () => store.getState().step(1),
      ArrowUp: () => store.getState().goToPly(0),
      ArrowDown: () =>
        store
          .getState()
          .goToPly(
            (store.getState().review?.plies.length ?? store.getState().parsed?.fens.length ?? 1) -
              1,
          ),
      Home: () => store.getState().goToPly(0),
      End: () =>
        store
          .getState()
          .goToPly(
            (store.getState().review?.plies.length ?? store.getState().parsed?.fens.length ?? 1) -
              1,
          ),
      f: () => store.getState().flip(),
      ' ': () =>
        useAnalysisStore.getState().setEngineEnabled(!useAnalysisStore.getState().engineEnabled),
      b: () => setBestArrow(!bestArrowShown),
      j: () => nextCritical(1),
      k: () => nextCritical(-1),
      r: () => startRetry(),
      m: () => updateSettings({ sounds: !settings.sounds }),
      Escape: () => {
        const s = store.getState();
        if (s.retry) s.setRetry(null);
        else if (s.previewUci) s.setPreviewUci(null);
        else if (s.explore) s.exitExplore();
        setSettingsOpen(false);
      },
    }),
    [
      nextCritical,
      startRetry,
      settings.sounds,
      store,
      updateSettings,
      setBestArrow,
      bestArrowShown,
    ],
  );
  useKeyboard(keyboardMap, settings.shortcuts);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  const cancelAnalysis = () => {
    tokenRef.current.cancelled = true;
    setAnalysisStopped(true);
    cancelEngineLoad();
    stopEngine();
    // Stop every pool worker too (no-op in multi-thread mode: no pool).
    poolRef.current?.terminate();
    store.getState().setAnalyzing(false);
  };

  const restartAnalysis = () => {
    setLoadError(null);
    if (parsed) void analyzeParsedRef.current?.(parsed, analyzeLimit);
  };

  /** The line becomes a game of its own; the review it came from stays saved. */
  const promoteVariation = (id: string) => {
    const pgn = variationPgn(store.getState(), id);
    if (!pgn) return;
    setPositionMode(false);
    setAnalyzeLimit(undefined);
    setPendingReview({ pgn });
    openPendingReview(); // it is open already: a reload is not a new game
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    void runAnalysisRef.current?.(pgn);
    store.getState().goToPly(Infinity);
  };

  const retryAvailable =
    !!currentPlyData?.classification &&
    (CRITICAL.has(currentPlyData.classification) || currentPlyData.classification === 'inaccuracy');

  // Per-move "re-analyze deeper": a fixed depth-24 look at the current
  // position (the same depth/movetime the live explorer uses), shown in
  // the engine-lines panel. The stored review is not rewritten.
  const reanalyzeDeeper = useCallback(async () => {
    if (deepBusy) return;
    const fen = baseFen;
    setDeepBusy(true);
    try {
      const client = await getEngineClient();
      const res = await client.analyze({
        fen,
        depth: 24,
        movetimeMs: 15000,
        multiPv: settings.multiPv,
      });
      const depth = res.lines.reduce((m, l) => Math.max(m, l.depth), 0);
      // Cut short, by another move for example, it can know less than the review.
      if (res.stopped || depth <= shownDepth) return;
      setDeepResult({ fen, lines: res.lines, depth });
      setExplainOpen(true);
    } catch {
      toast(t('review.analysisFailed'), 'error');
    } finally {
      setDeepBusy(false);
    }
  }, [deepBusy, baseFen, shownDepth, settings.multiPv, t, toast]);

  const avgDepth = review ? averageAchievedDepth(review.plies) : null;

  const headers = review?.headers ?? parsed?.headers ?? {};
  const baseTimeMs = parseTimeControl(headers.TimeControl)?.baseMs ?? null;
  const topColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor = orientation;
  const nameFor = (c: 'w' | 'b') =>
    c === 'w' ? (headers.White ?? t('common.white')) : (headers.Black ?? t('common.black'));
  const eloFor = (c: 'w' | 'b') => (c === 'w' ? headers.WhiteElo : headers.BlackElo);
  const clockFor = (c: 'w' | 'b'): number | undefined => {
    // Clock of the last move played by that color at the current ply.
    for (let p = currentPly; p >= 1; p--) {
      if (plies[p]?.color === c && plies[p]?.clockMs !== undefined) return plies[p].clockMs;
    }
    return undefined;
  };

  // Estimated time remaining from the observed completion rate (progress
  // updates are throttled to ≤10/s by the analyzer, which also re-renders us).
  const etaMs =
    analyzing && progress
      ? estimateRemainingMs(Date.now() - analysisStartRef.current, progress.done, progress.total)
      : null;
  const etaText = etaMs !== null && etaMs > 2000 ? formatEta(etaMs) : null;

  const termination = review?.termination ?? parsed?.termination;
  const finalResultMarker =
    termination && termination.result !== '*' ? termination.result : undefined;
  const atFinalPly = plies.length > 1 && currentPly === plies.length - 1 && !exploring;

  if (blocked960) {
    return (
      <div data-testid="chess960-blocked">
        <MessagePage
          label={t('termination.chess960Label')}
          title={t('termination.chess960Title')}
          body={t('termination.chess960Body')}
          homeLabel={t('review.backToInput')}
        />
      </div>
    );
  }

  if (loadError) {
    return (
      <MessagePage
        alert
        title={t('review.couldNotStart')}
        body={loadError}
        homeLabel={t('review.backToInput')}
      >
        {parsed?.pgn && <Button onClick={restartAnalysis}>{t('common.tryAgain')}</Button>}
      </MessagePage>
    );
  }

  const navigation: [IconName, MessageKey, () => void][] = [
    ['first', 'review.firstMove', () => goToPly(0)],
    ['previous', 'review.previousMove', () => store.getState().step(-1)],
    ['next', 'review.nextMove', () => store.getState().step(1)],
    ['last', 'review.lastMove', () => goToPly(plies.length - 1)],
    ['flip', 'review.flipBoard', () => store.getState().flip()],
  ];

  const evalBar = (horizontal: boolean) => (
    <EvalBar
      winProbWhite={evalDisplay.wp}
      evalText={evalDisplay.text}
      orientation={orientation}
      mate={evalDisplay.mate}
      wdlText={wdlText}
      resultMarker={atFinalPly ? finalResultMarker : undefined}
      horizontal={horizontal}
    />
  );

  const evalGraph = (
    <EvalGraph
      plies={plies}
      currentPly={currentPly}
      onSeek={goToPly}
      resultLabel={finalResultMarker}
    />
  );

  const moveList = (
    <div data-move-list className="flex h-full flex-col">
      {filterClass && (
        <div className="flex items-center justify-between gap-2 px-2 pt-2 text-xs text-muted">
          <span>{classificationLabel(locale, filterClass)}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => {
              // This button disappears; the focus goes to the list.
              e.currentTarget
                .closest('[data-move-list]')
                ?.querySelector<HTMLElement>('[role="listbox"]')
                ?.focus();
              store.getState().setFilterClass(null);
            }}
          >
            {t('summary.clearFilter')}
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <MoveList
          plies={plies}
          currentPly={currentPly}
          onSelect={goToPly}
          filterClass={filterClass}
          showEval
          baseTimeMs={baseTimeMs}
        />
      </div>
    </div>
  );

  const engineView = (
    <>
      <EngineControls
        enabled={engineEnabled}
        onToggle={(v) => useAnalysisStore.getState().setEngineEnabled(v)}
        depthLabel={t('engine.depthLabel', {
          depth: shownDepth || DEPTH_PRESETS[settings.depth].depth,
        })}
        mode={engineMode}
        engineName={engineName}
      />
      {deepForCurrent && (
        <p className="px-3 text-xs font-semibold text-accent">
          {t('review.deeperResult', { depth: deepForCurrent.depth })}
        </p>
      )}
      <EngineLines
        fen={baseFen}
        lines={engineEnabled ? shownLines : []}
        thinking={liveThinking}
        depth={shownDepth}
        onPreviewPv={(moves) => store.getState().setPreviewUci(moves)}
        onPlayPv={(moves) => {
          store.getState().setPreviewUci(null);
          for (const u of moves) store.getState().playUserMove(u);
        }}
      />
    </>
  );

  const variationsView = variations.length > 0 && (
    <section className="border-t px-4 py-2 lg:max-h-36 lg:overflow-y-auto">
      <h2 className="text-xs font-semibold text-muted">{t('review.variations')}</h2>
      <VariationTree
        nodes={variations}
        activeId={explore?.chain[explore.chain.length - 1] ?? null}
        onSelect={(node) => store.getState().selectVariationNode(node.id)}
        onDelete={(id) => {
          const san = findNode(variations, id)?.node.san ?? '';
          if (window.confirm(t('moves.deleteConfirm', { san })))
            store.getState().deleteVariation(id);
        }}
        onPromote={promoteVariation}
      />
    </section>
  );

  const exploredSan = explore && findNode(variations, explore.chain.at(-1) ?? '')?.node.san;

  const jumpTo = (ply: number) => {
    goToPly(ply);
    setPanelMode('review');
  };

  // A saved review keeps the depth it was made with, whatever is chosen now.
  const targetDepth = review?.engine.depth ?? DEPTH_PRESETS[settings.depth].depth;
  const preset = (Object.keys(DEPTH_PRESETS) as AnalysisDepth[]).find(
    (k) => DEPTH_PRESETS[k].depth === targetDepth,
  );

  return (
    <div className="min-h-screen bg-page text-ink">
      <AppHeader className="max-w-[1400px]" onOpenSettings={openSettings}>
        {analyzing && (
          <Button variant="danger" size="sm" onClick={cancelAnalysis}>
            {t('review.cancelAnalysis')}
          </Button>
        )}
        {/* No room for both on phones; the brand leads home as well. */}
        <Button
          variant="secondary"
          size="sm"
          className={analyzing ? 'max-sm:hidden' : ''}
          onClick={() => router.push('/')}
        >
          {t('review.newGame')}
        </Button>
      </AppHeader>

      {/* --board is the side of the board: the chosen size, but never so tall
          that players and move buttons drop below the window. */}
      <main
        className="mx-auto grid max-w-[1400px] grid-cols-1 items-start gap-3 px-3 pb-8 sm:gap-4 sm:px-4 lg:grid-cols-[minmax(0,calc(var(--board)_+_2.125rem))_minmax(22rem,30rem)] lg:grid-rows-[auto_1fr] lg:justify-center"
        style={
          {
            '--board': `min(${settings.boardSizePx}px, max(20rem, 100vh - 13rem))`,
          } as React.CSSProperties
        }
      >
        <div className="mx-auto w-full max-w-[calc(var(--board)_+_2.125rem)]">
          <div className="sm:pl-[2.125rem]">
            <PlayerBar
              name={nameFor(topColor)}
              elo={eloFor(topColor)}
              fen={displayFen}
              color={topColor}
              clockMs={clockFor(topColor)}
              active={plies[currentPly]?.color === topColor}
            />
          </div>
          <div className="flex gap-2">
            <div className="hidden w-[26px] shrink-0 sm:block">{evalBar(false)}</div>
            <div className="min-w-0 flex-1">
              <div className="sm:hidden">{evalBar(true)}</div>
              <div
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  (e.currentTarget as HTMLDivElement).dataset.swipeX = String(t.clientX);
                }}
                onTouchEnd={(e) => {
                  const startX = Number(
                    (e.currentTarget as HTMLDivElement).dataset.swipeX ?? 'NaN',
                  );
                  const endX = e.changedTouches[0].clientX;
                  if (!Number.isNaN(startX) && Math.abs(endX - startX) > 48) {
                    store.getState().step(endX < startX ? 1 : -1);
                  }
                }}
              >
                <Board
                  fen={displayFen}
                  orientation={orientation}
                  interactive
                  onUserMove={onUserMove}
                  lastMove={lastMove}
                  suggestionArrows={arrows}
                  badge={badge}
                  boardTheme={settings.boardTheme}
                  coordinates={settings.coordinates}
                  animationMs={settings.animationMs}
                />
              </div>
            </div>
          </div>
          <div className="sm:pl-[2.125rem]">
            <PlayerBar
              name={nameFor(bottomColor)}
              elo={eloFor(bottomColor)}
              fen={displayFen}
              color={bottomColor}
              clockMs={clockFor(bottomColor)}
              active={plies[currentPly]?.color === bottomColor}
            />

            <div
              className="mt-1 grid grid-cols-5 gap-1.5"
              role="group"
              aria-label={t('review.navigationControls')}
            >
              {navigation.map(([icon, label, onClick]) => (
                <Button
                  key={icon}
                  variant="secondary"
                  className="px-0"
                  aria-label={t(label)}
                  title={t(label)}
                  onClick={onClick}
                >
                  <Icon name={icon} />
                </Button>
              ))}
            </div>
            {exploring && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-base bg-panel px-3 py-1.5 text-sm">
                <p role="status">{t('review.exploring')}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  onClick={() => store.getState().exitExplore()}
                >
                  {t('review.backToGame')}
                </Button>
              </div>
            )}

            {atFinalPly && termination && (
              <div className="mt-2">
                <TerminationBanner
                  termination={termination}
                  whiteName={nameFor('w')}
                  blackName={nameFor('b')}
                  compact
                />
              </div>
            )}
          </div>
        </div>

        {/* Copy, download, share: after the panel on phones, under the board on wide screens. */}
        <div className="order-last grid grid-cols-2 justify-center gap-1 sm:flex lg:col-start-1 lg:row-start-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const text = review ? buildAnnotatedPgn(review, locale) : (parsed?.pgn ?? '');
              void copyText(text).then((ok) =>
                toast(ok ? t('review.pgnCopied') : t('review.copyFailed'), ok ? 'info' : 'error'),
              );
            }}
          >
            {t('review.copyPgn')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void copyText(displayFen).then((ok) =>
                toast(ok ? t('review.fenCopied') : t('review.copyFailed'), ok ? 'info' : 'error'),
              );
            }}
          >
            {t('review.copyFen')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!review}
            onClick={() => {
              if (!review) return;
              downloadText(
                `${(headers.White ?? 'white').replace(/\s+/g, '_')}_vs_${(headers.Black ?? 'black').replace(/\s+/g, '_')}_annotated.pgn`,
                buildAnnotatedPgn(review, locale),
              );
              toast(t('review.annotatedDownloaded'));
            }}
          >
            {t('review.downloadPgn')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!parsed?.pgn}
            onClick={() => {
              if (!parsed?.pgn) return;
              const url = shareUrlForPgn(parsed.pgn, window.location.origin);
              void copyText(url).then((ok) =>
                toast(
                  ok ? t('review.shareLinkCopied') : t('review.copyFailed'),
                  ok ? 'info' : 'error',
                ),
              );
            }}
          >
            {t('review.shareLink')}
          </Button>
        </div>

        <aside className="flex min-w-0 flex-col overflow-hidden rounded-base bg-panel shadow-lg lg:sticky lg:top-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100vh-4.75rem)]">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b px-4 py-1.5">
            <h1 className="text-base font-bold">{t('review.title')}</h1>
            {review && !positionMode && (
              <div
                ref={viewSwitchRef}
                role="group"
                aria-label={t('review.viewLabel')}
                className="flex flex-wrap gap-1 rounded-base bg-panel2 p-1"
              >
                {(['summary', 'review'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={panelMode === mode}
                    onClick={() => setPanelMode(mode)}
                    className={tabClass(panelMode === mode)}
                  >
                    {t(mode === 'summary' ? 'review.summary' : 'moves.movesLabel')}
                  </button>
                ))}
              </div>
            )}
          </div>
          {termination && !positionMode && (
            <TerminationBanner
              termination={termination}
              whiteName={nameFor('w')}
              blackName={nameFor('b')}
            />
          )}
          {review?.opening && (
            <p className="truncate border-b px-4 py-1.5 text-center text-xs text-muted">
              {review.opening.eco} {review.opening.name}
            </p>
          )}
          {parsed && parsed.moves.length > 200 && !positionMode && (
            <div className="flex items-center justify-center gap-2 border-b px-4 py-1.5 text-xs text-muted">
              <label htmlFor="analyze-limit">{t('termination.analyzeFirstLabel')}</label>
              <select
                id="analyze-limit"
                className={SELECT_CLASS}
                value={analyzeLimit === undefined ? 'full' : String(analyzeLimit)}
                onChange={(e) => {
                  const v = e.target.value;
                  const limit = v === 'full' ? undefined : Number(v);
                  setAnalyzeLimit(limit);
                  const game = useGameStore.getState().parsed;
                  if (game && analyzeParsedRef.current) {
                    void analyzeParsedRef.current(game, limit);
                  }
                }}
              >
                <option value="full">{t('termination.analyzeFull')}</option>
                <option value="200">{t('termination.analyzeFirst100')}</option>
                <option value="400">{t('termination.analyzeFirst200')}</option>
              </select>
            </div>
          )}
          {!engineReady && (analyzing || engineNeeded) && (
            <div className="flex flex-wrap items-center justify-center gap-2 border-b px-4 py-1.5 text-center text-xs text-muted">
              <p>
                {engineError
                  ? t('review.engineFailedToLoad', { error: engineError })
                  : engineLoadCancelled
                    ? t('review.engineDownloadCancelled')
                    : loadProgress !== null && loadBytes !== null
                      ? t('review.engineDownloading', {
                          size: formatFileSize(loadBytes, locale),
                          pct: Math.round(loadProgress),
                        })
                      : t('review.loadingEngine')}
              </p>
              {engineError || engineLoadCancelled ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void getEngineClient().catch(() => {})}
                >
                  {t('common.tryAgain')}
                </Button>
              ) : (
                !analyzing && (
                  <Button variant="secondary" size="sm" onClick={cancelEngineLoad}>
                    {t('common.cancel')}
                  </Button>
                )
              )}
            </div>
          )}

          {positionMode ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
              <div className="flex items-start gap-3">
                <CoachAvatar size={52} />
                <CoachBubble>
                  <p className="text-sm leading-snug">{t('review.positionCoach')}</p>
                </CoachBubble>
              </div>
              <section
                aria-label={t('review.engineSection')}
                className="rounded-base bg-panel2 p-1"
              >
                <h2 className="sr-only">{t('review.engineSection')}</h2>
                {engineView}
              </section>
              {variationsView}
            </div>
          ) : recoveryGame?.parseError ? (
            /* Truncated PGN recovery: valid prefix offered before analysis */
            <div className="flex min-h-0 flex-1 flex-col gap-3 p-4" data-testid="pgn-recovery">
              <div className="flex items-start gap-3">
                <CoachAvatar size={52} />
                <CoachBubble>
                  <p className="text-sm font-semibold leading-snug">
                    {t('termination.parseErrorTitle', { ply: recoveryGame.parseError.ply })}
                  </p>
                  <p className="mt-1 text-[13px] leading-snug text-muted">
                    {t('termination.parseErrorBody', {
                      san: recoveryGame.parseError.san,
                      count: recoveryGame.parseError.validMoves,
                    })}
                  </p>
                  <Button
                    size="lg"
                    className="mt-3 w-full"
                    onClick={() => {
                      const game = recoveryGame;
                      setRecoveryGame(null);
                      if (game && analyzeParsedRef.current) void analyzeParsedRef.current(game);
                    }}
                  >
                    {t('termination.analyzeUpTo', {
                      move: lastMoveNumber(recoveryGame),
                    })}
                  </Button>
                </CoachBubble>
              </div>
            </div>
          ) : !review ? (
            /* Analyzing state */
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-start gap-3 p-4 pb-2">
                <CoachAvatar size={52} />
                <CoachBubble>
                  <p className="text-sm font-semibold leading-snug">
                    {analyzing
                      ? t('review.analyzingGame')
                      : analysisStopped
                        ? t('review.analysisStopped')
                        : t('review.gettingReady')}
                  </p>
                  {analysisStopped && (
                    <Button size="sm" className="mt-2" onClick={restartAnalysis}>
                      {t('common.tryAgain')}
                    </Button>
                  )}
                  <p className="mt-1 text-[13px] leading-snug text-muted">
                    {analyzing && progress
                      ? etaText
                        ? t('review.analyzingEta', {
                            done: progress.done,
                            total: progress.total,
                            eta: etaText,
                          })
                        : t('review.analyzingProgress', {
                            done: progress.done,
                            total: progress.total,
                          })
                      : t('review.fullSummaryLater')}
                  </p>
                  {analyzing && progress && (
                    <span
                      role="progressbar"
                      aria-label={t('review.analysisProgress')}
                      aria-valuemin={0}
                      aria-valuemax={progress.total}
                      aria-valuenow={progress.done}
                      className="mt-2 block h-2 overflow-hidden rounded-full bg-hover"
                    >
                      <span
                        className="block h-full rounded bg-accent transition-all"
                        style={{
                          width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`,
                        }}
                      />
                    </span>
                  )}
                </CoachBubble>
              </div>
              <div className="px-4">{evalGraph}</div>
              <div className="mx-2 mt-2 border-t max-lg:h-[340px] lg:min-h-0 lg:flex-1">
                {moveList}
              </div>
            </div>
          ) : panelMode === 'summary' ? (
            /* Summary: what to do next, then results, most important first.
               The key keeps React from turning the focused button into another one. */
            <div key="summary" className="min-h-0 flex-1 scroll-py-2 overflow-y-auto pb-3">
              <div className="flex items-start gap-3 p-4 pb-3">
                <CoachAvatar size={56} />
                <CoachBubble>
                  <p className="text-[15px] font-medium leading-snug">{t('review.coachSummary')}</p>
                </CoachBubble>
              </div>
              <div className="px-4 pb-4">
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => jumpTo(plies.length > 1 ? 1 : 0)}
                >
                  {t('review.startReview')}
                </Button>
              </div>

              {/* Players / accuracy table */}
              <div className="border-t px-4 py-3">
                <div className="grid grid-cols-[minmax(5.5rem,1fr)_minmax(4.5rem,1.3fr)_minmax(4.5rem,1.3fr)] items-center gap-x-3 overflow-x-auto gap-y-2">
                  <span />
                  <span className="self-end break-words text-center text-sm font-semibold leading-tight">
                    {nameFor('w')}
                  </span>
                  <span className="self-end break-words text-center text-sm font-semibold leading-tight">
                    {nameFor('b')}
                  </span>
                  <span className="text-sm font-medium text-muted">{t('review.players')}</span>
                  <span className="flex justify-center">
                    <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-md bg-boardlight ring-1 ring-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pieceSrc(settings.pieceSet, 'wP')}
                        alt={t('common.white')}
                        className="h-9 w-9"
                        draggable={false}
                      />
                    </span>
                  </span>
                  <span className="flex justify-center">
                    <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-md bg-boarddark ring-1 ring-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pieceSrc(settings.pieceSet, 'bP')}
                        alt={t('common.black')}
                        className="h-9 w-9"
                        draggable={false}
                      />
                    </span>
                  </span>
                  <span className="text-sm font-medium text-muted">{t('review.accuracy')}</span>
                  <span className="flex justify-center">
                    <span className="min-w-[4.25rem] rounded-md bg-white px-2 py-1 text-center text-lg font-bold tabular-nums text-black ring-1 ring-line">
                      {review.accuracy.white !== null ? formatDecimal1(review.accuracy.white) : '—'}
                    </span>
                  </span>
                  <span className="flex justify-center">
                    <span className="min-w-[4.25rem] rounded-md bg-black px-2 py-1 text-center text-lg font-bold tabular-nums text-white ring-1 ring-line">
                      {review.accuracy.black !== null ? formatDecimal1(review.accuracy.black) : '—'}
                    </span>
                  </span>
                  {review.performance && (
                    <>
                      <span
                        className="text-sm font-medium text-muted"
                        title={performanceEstimateNote(locale)}
                      >
                        {t('review.performanceEstimate')}
                      </span>
                      <span className="text-center text-[13px] font-bold leading-snug text-info">
                        {review.performance.white
                          ? performanceBandLabel(locale, review.performance.white.band)
                          : '—'}
                      </span>
                      <span className="text-center text-[13px] font-bold leading-snug text-info">
                        {review.performance.black
                          ? performanceBandLabel(locale, review.performance.black.band)
                          : '—'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <figure className="border-t px-4 py-3">
                <figcaption className="mb-2 text-xs leading-relaxed text-muted">
                  <span className="block text-sm font-semibold text-ink">
                    {t('engine.evalGraph')}
                  </span>
                  {t('review.graphHelp')}
                </figcaption>
                {evalGraph}
              </figure>

              <SummaryTable
                counts={review.counts}
                whiteName={nameFor('w')}
                blackName={nameFor('b')}
                activeClass={filterClass}
                onSelectClass={(c) => {
                  store.getState().setFilterClass(c);
                  if (c) {
                    const list = review.plies;
                    const first = list.findIndex((p) => p.classification === c);
                    if (first >= 1) jumpTo(first);
                  }
                }}
                onStepClass={stepClass}
              />

              <EplChart plies={plies} currentPly={currentPly} onJump={jumpTo} />
              <StatisticsPanel review={review} onJump={jumpTo} />

              {review.opening && (
                <div className="border-t px-4 py-3 text-sm leading-relaxed text-muted">
                  <span className="font-semibold text-ink">{t('review.openingLabel')}</span>{' '}
                  {review.opening.eco} {review.opening.name}
                  {review.opening.sequenceSan.length > 0 && (
                    <span className="block truncate text-xs">
                      {review.opening.sequenceSan.join(' ')}
                    </span>
                  )}
                  {review.opening.leftBookAtPly !== undefined && (
                    <span className="mt-1.5 block">
                      {plies[review.opening.leftBookAtPly]?.san
                        ? (() => {
                            const parts = t('review.leftBookPlayed', {
                              move: moveNumberOf(plies[review.opening.leftBookAtPly]),
                              san: '\u0001',
                            }).split('\u0001');
                            return (
                              <>
                                {parts[0]}
                                <strong className="text-ink">
                                  {plies[review.opening.leftBookAtPly].san}
                                </strong>
                                {parts[1] ?? ''}
                              </>
                            );
                          })()
                        : `${t('review.leftBookAtMove', { move: Math.ceil(review.opening.leftBookAtPly / 2) })}.`}
                    </span>
                  )}
                  {review.opening.leftBookAtPly !== undefined &&
                    continuations !== null &&
                    (continuations.length === 0 ? (
                      <span className="mt-1 block">{t('review.noBookContinuations')}</span>
                    ) : (
                      <span className="mt-1 block">
                        <span className="font-semibold text-ink">
                          {t('review.bookContinuations')}
                        </span>
                        {continuations.map((c) => (
                          <span key={c.san} className="block text-xs">
                            {c.san} — {c.eco} {c.name}
                          </span>
                        ))}
                      </span>
                    ))}
                </div>
              )}
            </div>
          ) : (
            /* Moves: the coach on one move at a time */
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <div className="flex items-start gap-3 p-4 pb-2">
                <CoachAvatar size={56} />
                {retry ? (
                  <CoachBubble>
                    <p className="text-[15px] font-bold leading-snug">
                      {t('review.findBetterMove')}
                    </p>
                    <p
                      role="status"
                      className={`mt-0.5 text-[13px] leading-snug ${RETRY_TEXT[retry.verdict][1]}`}
                    >
                      {t(RETRY_TEXT[retry.verdict][0])}
                    </p>
                    <span className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const target = review?.plies[retry.basePly + 1];
                          if (target?.bestMoveUci) {
                            store.getState().setPreviewUci([target.bestMoveUci]);
                            setBestArrow(true);
                          }
                        }}
                      >
                        {t('review.showSolution')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => store.getState().setRetry(null)}
                      >
                        {t('review.skip')}
                      </Button>
                    </span>
                  </CoachBubble>
                ) : (
                  <CoachBubble>
                    {currentPlyData && currentPlyData.ply >= 1 && currentPlyData.san ? (
                      <>
                        <span className="flex items-start justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[15px] font-bold leading-snug">
                            {currentPlyData.classification && (
                              <ClassBadge
                                classification={currentPlyData.classification}
                                size={20}
                              />
                            )}
                            {currentPlyData.classification
                              ? t('feedback.moveIsPhraseNoPeriod', {
                                  san: currentPlyData.san,
                                  phrase: classificationPhrase(
                                    locale,
                                    currentPlyData.classification,
                                  ),
                                })
                              : t('feedback.played', { san: currentPlyData.san })}
                          </span>
                          <span className="shrink-0 rounded bg-panel px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums">
                            {formatEval(currentPlyData.evalWhiteCp, currentPlyData.mate)}
                          </span>
                        </span>
                        <span className="mt-1 block text-[13.5px] leading-snug text-muted">
                          {coachText}
                        </span>
                        {currentPlyData.bestMoveSan &&
                          currentPlyData.bestMoveSan !== currentPlyData.san &&
                          currentPlyData.classification &&
                          (CRITICAL.has(currentPlyData.classification) ||
                            currentPlyData.classification === 'inaccuracy') && (
                            <span className="mt-1 block text-[13.5px] leading-snug text-muted">
                              {(() => {
                                const parts = t('review.bestWas', { best: '\u0001' }).split(
                                  '\u0001',
                                );
                                return (
                                  <>
                                    {parts[0]}
                                    <strong>{currentPlyData.bestMoveSan}</strong>
                                    {parts[1] ?? ''}
                                  </>
                                );
                              })()}
                            </span>
                          )}
                      </>
                    ) : exploredSan ? (
                      <span className="flex items-start justify-between gap-2 text-[15px] font-bold leading-snug">
                        {t('feedback.played', { san: exploredSan })}
                        <span className="shrink-0 rounded bg-panel px-1.5 py-0.5 font-mono text-xs tabular-nums">
                          {evalDisplay.text}
                        </span>
                      </span>
                    ) : (
                      <>
                        <span className="block text-[15px] font-bold leading-snug">
                          {t('review.startingPosition')}
                        </span>
                        <span className="mt-1 block text-[13.5px] leading-snug text-muted">
                          {t('review.startingHint')}
                        </span>
                      </>
                    )}
                  </CoachBubble>
                )}
              </div>

              <div className="flex flex-wrap gap-2 px-4 pb-2">
                <Button
                  variant="secondary"
                  size="lg"
                  className="flex-1"
                  onClick={() => setExplainOpen((v) => !v)}
                  aria-expanded={explainOpen}
                >
                  <Icon name="explain" />
                  {t('review.explain')}
                </Button>
                <Button
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    if (currentPly >= plies.length - 1) setPanelMode('summary');
                    else store.getState().step(1);
                  }}
                >
                  {t(currentPly >= plies.length - 1 ? 'review.finish' : 'review.next')}
                </Button>
              </div>
              {!retry && (
                <div className="flex flex-wrap gap-2 px-4 pb-1">
                  {currentPlyData?.bestMoveSan && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="max-sm:flex-auto max-sm:px-2"
                      onClick={() => setBestArrow(!bestArrowShown)}
                    >
                      {t(bestArrowShown ? 'review.hideBestMove' : 'review.showBestMove')}
                    </Button>
                  )}
                  {retryAvailable && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="max-sm:flex-auto max-sm:px-2"
                      onClick={startRetry}
                    >
                      <Icon name="retry" className="h-4 w-4" />
                      {t('review.retryThisMove')}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    className="max-sm:flex-auto max-sm:px-2"
                    onClick={() => nextCritical(1)}
                  >
                    {t('review.nextCriticalMoment')}
                  </Button>
                </div>
              )}

              {explainOpen && (
                <section
                  className="mx-4 mt-2 rounded-base bg-panel2 p-1"
                  aria-label={t('review.engineExplanation')}
                >
                  {engineView}
                  {currentPlyData && !retry && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 w-full"
                      onClick={() => void reanalyzeDeeper()}
                      loading={deepBusy}
                      disabled={analyzing} // it would cut the analysis short
                    >
                      {deepBusy
                        ? t('review.reanalyzingDeeper', { depth: 24 })
                        : t('review.reanalyzeDeeper')}
                    </Button>
                  )}
                </section>
              )}

              <div className="mx-2 mt-2 border-t max-lg:h-[340px] max-lg:shrink-0 lg:min-h-40 lg:flex-1">
                {moveList}
              </div>
              {variationsView}
              <div className="border-t px-4 py-2">{evalGraph}</div>
            </div>
          )}

          <Disclosure label={t('review.details')} className="border-t px-4 text-xs text-muted">
            <div className="space-y-1.5 pb-3 leading-relaxed">
              <p>
                {t(engineWasmSize ? 'review.engineFooter' : 'review.engineFooterNoSize', {
                  name: engineName,
                  version: engineVersion ? ` ${engineVersion}` : '',
                  build: t(BUILD_MESSAGE_KEY[engineMode]),
                  file: engineBuildFile ? ` (${engineBuildFile})` : '',
                  size: engineWasmSize ? formatFileSize(engineWasmSize, locale) : '',
                })}
              </p>
              <p>
                {[
                  preset && t(PRESET_MESSAGE_KEY[preset]),
                  t('engine.depthLabel', { depth: targetDepth }),
                  avgDepth !== null &&
                    t('review.analyzedAtDepthAvg', { depth: formatDecimal1(avgDepth) }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {review && preset !== 'deep' && <p>{t('review.adaptiveDepthNote')}</p>}
            </div>
          </Disclosure>
        </aside>
      </main>

      <div aria-live="polite" className="sr-only">
        {currentPlyData?.san
          ? currentPlyData.classification
            ? t('review.liveMoveClassified', {
                move: moveNumberOf(currentPlyData),
                san: currentPlyData.san,
                classification: classificationLabel(locale, currentPlyData.classification),
              })
            : t('review.liveMove', {
                move: moveNumberOf(currentPlyData),
                san: currentPlyData.san,
              })
          : ''}
      </div>

      <div role="status" className="sr-only">
        {!engineReady && engineError
          ? t('review.engineFailedToLoad', { error: engineError })
          : !engineReady && engineLoadCancelled
            ? t('review.engineDownloadCancelled')
            : review && !analyzing
              ? t('review.analysisComplete')
              : ''}
      </div>

      {drawerMounted && (
        <SettingsDrawer
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onChange={updateSettings}
        />
      )}
      <ToastViewport toasts={toasts} />
    </div>
  );
}

export default function ReviewPage() {
  const locale = useSettingsStore((s) => s.settings.locale) ?? 'en';
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-page text-ink">
          <p className="text-muted">{translate(locale, 'review.loadingReview')}</p>
        </div>
      }
    >
      <ReviewInner />
    </Suspense>
  );
}
