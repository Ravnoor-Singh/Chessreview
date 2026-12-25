'use client';

import { useMessages } from '@/i18n/useMessages';
import { reasonText } from '@/i18n/helpers';

import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { formatEval, moveNumberOf } from '@/lib/format';
import { formatSpentTime, isTimeTrouble } from '@/lib/clocks';
import type { MoveClass, PlyAnalysis } from '@/lib/types';
import { ClassBadge } from '@/components/board/SquareBadge';
import { ClockGlyph } from '@/components/review/StatisticsPanel';

export interface MoveListProps {
  plies: PlyAnalysis[];
  currentPly: number;
  onSelect: (ply: number) => void;
  filterClass: MoveClass | null;
  showEval: boolean;
  /** Game base time (ms) from the TimeControl header, for the 10% time-trouble rule. */
  baseTimeMs?: number | null;
}

const ROW_TINT: Partial<Record<MoveClass, string>> = {
  blunder: 'rgba(202,52,49,0.12)',
  brilliant: 'rgba(27,172,166,0.12)',
};

/** Memoized: stepping through a game must not redraw every move. */
const MoveCell = memo(function MoveCell({
  ply,
  active,
  onSelect,
  filterClass,
  showEval,
  baseTimeMs,
  cellRef,
  total,
}: {
  ply: PlyAnalysis | undefined;
  active: boolean;
  onSelect: (ply: number) => void;
  filterClass: MoveClass | null;
  showEval: boolean;
  baseTimeMs?: number | null;
  cellRef?: RefObject<HTMLButtonElement | null>;
  /** Moves in the whole game: a long list mounts only a window of them. */
  total: number;
}) {
  const { t, locale } = useMessages();
  if (!ply || !ply.san) return <span className="block px-2 py-1.5" aria-hidden />;
  const dimmed = filterClass !== null && ply.classification !== filterClass;
  return (
    <button
      type="button"
      ref={cellRef}
      id={`move-${ply.ply}`}
      tabIndex={-1}
      onClick={() => onSelect(ply.ply)}
      role="option"
      aria-selected={active}
      aria-setsize={total}
      aria-posinset={ply.ply}
      className={`flex w-full items-center gap-1 rounded px-2 py-1.5 text-left text-sm transition-opacity ${
        active ? 'bg-hover font-bold' : 'hover:bg-hover/60'
      } ${dimmed ? 'text-muted' : 'text-ink'}`}
    >
      <span className="min-w-0 flex-1 truncate">{ply.san}</span>
      {ply.timeSpentMs !== undefined && (
        <span
          className="shrink-0 text-xs tabular-nums text-muted"
          title={t('moves.timeSpent', { time: formatSpentTime(ply.timeSpentMs) })}
        >
          {formatSpentTime(ply.timeSpentMs)}
        </span>
      )}
      {isTimeTrouble(ply.clockMs, baseTimeMs) && (
        <span
          className="shrink-0 text-muted"
          role="img"
          aria-label={t('moves.timeTrouble')}
          title={t('moves.timeTroubleTitle')}
        >
          <ClockGlyph className="h-3 w-3" />
        </span>
      )}
      {showEval && (
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
          {formatEval(ply.evalWhiteCp, ply.mate)}
        </span>
      )}
      {ply.classification && (
        <span
          className={`shrink-0 ${dimmed ? 'opacity-30' : ''}`}
          title={
            ply.reason
              ? t('moves.whyLabel', { text: reasonText(locale, ply.reason) ?? ply.reason })
              : undefined
          }
        >
          <ClassBadge classification={ply.classification} size={16} reason={ply.reason} />
        </span>
      )}
    </button>
  );
});

/** Stable row height (px) used by the virtualized rendering path. */
export const MOVE_ROW_HEIGHT = 36;
/** Games with more rows than this are windowed instead of fully rendered. */
export const VIRTUALIZE_AFTER_ROWS = 80;
const OVERSCAN_ROWS = 8;

export default function MoveList({
  plies,
  currentPly,
  onSelect,
  filterClass,
  showEval,
  baseTimeMs,
}: MoveListProps) {
  const { t } = useMessages();
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(480);
  // Touch buttons are 44px tall (globals.css); shorter rows would overlap.
  const [rowHeight] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
      ? 44
      : MOVE_ROW_HEIGHT,
  );

  // plies[0] is the start position. When Black moves first, the first row has no white move.
  const skip = plies[1]?.color === 'b' ? 1 : 0;
  const firstNo = plies[1] ? moveNumberOf(plies[1]) : 1;
  const moveCount = plies.length > 1 ? Math.ceil((plies.length - 1 + skip) / 2) : 0;
  const virtualized = moveCount > VIRTUALIZE_AFTER_ROWS;

  // Keep the active move visible by scrolling ONLY this list's own container.
  // (scrollIntoView also scrolls the window, which dragged the whole page
  // down when stepping through moves — the bug this replaces.)
  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    if (virtualized) {
      // The active row may not be mounted: scroll by row arithmetic.
      if (currentPly < 1) return;
      const rowIdx = Math.floor((currentPly - 1 + skip) / 2);
      const rowTop = rowIdx * rowHeight;
      const viewTop = box.scrollTop;
      const viewBottom = viewTop + box.clientHeight;
      if (rowTop < viewTop || rowTop + rowHeight > viewBottom) {
        if (typeof box.scrollTo === 'function') {
          box.scrollTo({ top: Math.max(0, rowTop - box.clientHeight / 2 + rowHeight / 2) });
        } else {
          box.scrollTop = Math.max(0, rowTop - box.clientHeight / 2 + rowHeight / 2);
        }
      }
      return;
    }
    const el = activeRef.current;
    if (!el) return;
    const elTop = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    const target = elTop - box.clientHeight / 2 + el.clientHeight / 2;
    if (typeof box.scrollTo === 'function') box.scrollTo({ top: Math.max(0, target) });
    else box.scrollTop = Math.max(0, target);
  }, [currentPly, virtualized, rowHeight, skip]);

  useEffect(() => {
    const box = containerRef.current;
    if (!box || !virtualized) return;
    setViewportH(box.clientHeight || 480);
    setScrollTop(box.scrollTop);
  }, [virtualized, plies.length]);

  const allRows = Array.from({ length: moveCount }, (_, idx) => {
    const white = 2 * idx + 1 - skip;
    return {
      moveNo: firstNo + idx,
      white: (white > 0 ? plies[white] : undefined) as PlyAnalysis | undefined,
      black: plies[white + 1] as PlyAnalysis | undefined,
    };
  });

  // Windowing: render only the rows around the scroll position, with
  // spacer blocks preserving the full scroll height (stable item height).
  let startRow = 0;
  let endRow = allRows.length;
  if (virtualized) {
    startRow = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS);
    endRow = Math.min(
      allRows.length,
      Math.ceil((scrollTop + viewportH) / rowHeight) + OVERSCAN_ROWS,
    );
  }
  const rows = allRows.slice(startRow, endRow);

  return (
    <div
      ref={containerRef}
      className="h-full overflow-y-auto p-1.5 focus-visible:-outline-offset-2"
      role="listbox"
      aria-label={t('moves.movesLabel')}
      // The list keeps the focus and points at the current move, because a long
      // list unmounts the rows that scroll away. Left, Right, Home and End are
      // page shortcuts.
      tabIndex={0}
      aria-activedescendant={plies[currentPly]?.san ? `move-${currentPly}` : undefined}
      onKeyDown={(e) => {
        const to = { ArrowUp: currentPly - 1, ArrowDown: currentPly + 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        if (plies[to]) onSelect(to);
      }}
      onScroll={
        virtualized
          ? (e) => {
              setScrollTop(e.currentTarget.scrollTop);
              setViewportH(e.currentTarget.clientHeight || 480);
            }
          : undefined
      }
    >
      {allRows.length === 0 ? (
        <p className="px-2 py-3 text-sm text-muted">{t('moves.noMovesYet')}</p>
      ) : (
        // The list elements only lay out the rows; a listbox holds options.
        <ol role="none">
          {virtualized && startRow > 0 && (
            <li role="none" style={{ height: startRow * rowHeight }} />
          )}
          {rows.map(({ moveNo, white, black }) => {
            const tint: MoveClass | undefined =
              white?.classification === 'blunder' || white?.classification === 'brilliant'
                ? white.classification
                : black?.classification === 'blunder' || black?.classification === 'brilliant'
                  ? black.classification
                  : undefined;
            return (
              <li
                key={moveNo}
                role="none"
                className="grid grid-cols-[2.25rem_1fr_1fr] items-center rounded"
                style={{
                  ...(tint ? { backgroundColor: ROW_TINT[tint] } : undefined),
                  ...(virtualized ? { height: rowHeight } : undefined),
                }}
              >
                <span aria-hidden className="px-1 text-center text-xs tabular-nums text-muted">
                  {moveNo}.
                </span>
                <MoveCell
                  ply={white}
                  total={plies.length - 1}
                  active={white?.ply === currentPly}
                  onSelect={onSelect}
                  filterClass={filterClass}
                  showEval={showEval}
                  baseTimeMs={baseTimeMs}
                  cellRef={white?.ply === currentPly ? activeRef : undefined}
                />
                <MoveCell
                  ply={black}
                  total={plies.length - 1}
                  active={black?.ply === currentPly}
                  onSelect={onSelect}
                  filterClass={filterClass}
                  showEval={showEval}
                  baseTimeMs={baseTimeMs}
                  cellRef={black?.ply === currentPly ? activeRef : undefined}
                />
              </li>
            );
          })}
          {virtualized && endRow < allRows.length && (
            <li role="none" style={{ height: (allRows.length - endRow) * rowHeight }} />
          )}
        </ol>
      )}
    </div>
  );
}
