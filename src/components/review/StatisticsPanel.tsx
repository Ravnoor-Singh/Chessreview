'use client';

import { useMessages } from '@/i18n/useMessages';

import { useMemo, useState } from 'react';
import { computeGameStatistics, type PlayerStatistics } from '@/analysis/statistics';
import { formatPlayerClock, parseTimeControl } from '@/lib/clocks';
import type { GameReview } from '@/lib/types';

export interface StatisticsPanelProps {
  review: GameReview;
  /** Jump to a ply (the page switches to the walkthrough). */
  onJump: (ply: number) => void;
}

/** Small inline clock glyph (SVG, no emoji-font dependence). */
export function ClockGlyph({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden focusable="false">
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M8 5v3.2l2.1 1.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PhaseCell({ stats }: { stats: PlayerStatistics }) {
  if (!stats.phaseTimes) return <span className="text-muted">—</span>;
  const { openingMs, middlegameMs, endgameMs } = stats.phaseTimes;
  return (
    <span className="tabular-nums">
      {formatPlayerClock(openingMs)} / {formatPlayerClock(middlegameMs)} /{' '}
      {formatPlayerClock(endgameMs)}
    </span>
  );
}

/**
 * Collapsible "Statistics" section for the summary screen (Prompt 6):
 * ACPL, longest best-or-better streak, biggest single-move eval swing
 * (a button that jumps to that ply), time spent by phase (opening /
 * middlegame / endgame — only when the game carries clocks) and the
 * time-trouble move count. All values come from the pure
 * computeGameStatistics module.
 */
export default function StatisticsPanel({ review, onJump }: StatisticsPanelProps) {
  const { t, formatNumber } = useMessages();
  const [open, setOpen] = useState(false);
  const stats = useMemo(
    () =>
      computeGameStatistics(review, {
        baseTimeMs: parseTimeControl(review.headers.TimeControl)?.baseMs ?? null,
      }),
    [review],
  );
  const players: { name: string; s: PlayerStatistics }[] = [
    { name: review.headers.White ?? t('common.white'), s: stats.white },
    { name: review.headers.Black ?? t('common.black'), s: stats.black },
  ];

  const rows: [string, (p: (typeof players)[number]) => React.ReactNode][] = [
    [t('summary.acpl'), ({ s }) => s.acpl],
    [t('summary.bestStreak'), ({ s }) => s.longestBestStreak],
    [
      t('summary.biggestSwing'),
      ({ name, s: { biggestSwing: swing, color } }) =>
        swing ? (
          <button
            type="button"
            onClick={() => onJump(swing.ply)}
            className="rounded px-1 font-semibold text-accent hover:underline"
            title={t('summary.jumpToSwing', { name, move: swing.moveNumber, san: swing.san })}
          >
            {swing.moveNumber}
            {color === 'b' ? '…' : '.'} {swing.san} (−
            {formatNumber(swing.epl, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
          </button>
        ) : (
          <span className="text-muted">—</span>
        ),
    ],
  ];
  if (stats.hasClocks) {
    rows.push(
      [
        `${t('summary.timeByPhase')} ${t('summary.timeByPhaseSub')}`,
        ({ s }) => <PhaseCell stats={s} />,
      ],
      [t('summary.timeTroubleMoves'), ({ s }) => s.timeTroubleCount],
    );
  }

  return (
    <section className="border-t px-4 py-1" aria-label={t('summary.gameStatistics')}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="statistics-panel-body"
        className="flex min-h-10 w-full items-center gap-2 rounded text-left text-sm font-semibold text-ink hover:bg-hover/50"
      >
        <span aria-hidden className={`text-muted transition-transform ${open ? 'rotate-90' : ''}`}>
          ▸
        </span>
        <span>{t('summary.statistics')}</span>
      </button>
      {open && (
        <div id="statistics-panel-body" className="px-1 pb-2">
          <table className="w-full table-fixed text-[13px]">
            <thead>
              <tr>
                <td />
                {players.map((p) => (
                  <th key={p.s.color} scope="col" className="break-words px-1 pb-1 align-bottom">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, cell]) => (
                <tr key={label}>
                  <th scope="row" className="py-1 text-left font-normal text-muted">
                    {label}
                    {label === t('summary.timeTroubleMoves') && (
                      <ClockGlyph className="ml-1 inline h-3.5 w-3.5" />
                    )}
                  </th>
                  {players.map((p) => (
                    <td key={p.s.color} className="px-1 py-1 text-center tabular-nums">
                      {cell(p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
