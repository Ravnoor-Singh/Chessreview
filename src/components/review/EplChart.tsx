'use client';

import { useMessages } from '@/i18n/useMessages';
import { moveFocus } from '@/lib/tabs';

import { moveNumberOf } from '@/lib/format';
import type { PlyAnalysis } from '@/lib/types';

export interface EplChartProps {
  plies: PlyAnalysis[];
  currentPly: number;
  onJump: (ply: number) => void;
}

/**
 * EPL-per-move bar chart for the summary screen (Prompt 6). One bar per
 * ply, height proportional to that move's expected-points loss, coloured
 * by the mover (light bar = White's move, dark bar = Black's move, the
 * EvalBar colour convention — legible in both themes). Every bar is a
 * real <button> that jumps the review to that ply; the chart is one Tab
 * stop and the arrow keys walk over the bars. The current move is marked
 * under its bar.
 */
export default function EplChart({ plies, currentPly, onJump }: EplChartProps) {
  const { t, formatNumber } = useMessages();
  const moves = plies.filter((p) => p.ply >= 1 && p.san);
  if (moves.length === 0) return null;
  const maxEpl = Math.max(0.01, ...moves.map((p) => p.epl ?? 0));
  return (
    <figure className="border-t px-4 py-3" aria-label={t('summary.eplPerMove')}>
      <figcaption className="mb-2 text-xs leading-relaxed text-muted">
        <span className="block text-sm font-semibold text-ink">{t('summary.eplPerMove')}</span>
        {t('summary.eplHelp')}
      </figcaption>
      <div
        className="flex h-16 items-end gap-px rounded-sm bg-panel2 px-1 pt-1.5"
        role="group"
        aria-label={t('summary.eplBars')}
        onKeyDown={(e) => moveFocus(e, 'button')}
      >
        {moves.map((p) => {
          const epl = p.epl ?? 0;
          const moveNo = moveNumberOf(p);
          const params = {
            move: `${moveNo}${p.color === 'b' ? '…' : '.'}`,
            san: p.san ?? '',
            epl: formatNumber(epl, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          };
          const current = p.ply === currentPly;
          return (
            <button
              key={p.ply}
              type="button"
              onClick={() => onJump(p.ply)}
              title={t('summary.eplBarLabel', params)}
              aria-label={t('summary.eplBarJump', params)}
              tabIndex={p.ply === Math.max(currentPly, moves[0].ply) ? 0 : -1}
              aria-current={current ? 'true' : undefined}
              className={`flex min-w-[3px] flex-1 items-end self-stretch border-b-4 px-0 py-0 hover:bg-hover ${
                current ? 'border-accent bg-hover' : 'border-transparent'
              }`}
            >
              <span
                aria-hidden
                className="block w-full rounded-sm"
                style={{
                  height: `${Math.max(epl > 0 ? 6 : 2, (epl / maxEpl) * 100)}%`,
                  backgroundColor: p.color === 'b' ? '#565350' : '#e8e8e8',
                  boxShadow: 'inset 0 0 0 1px var(--border-strong)',
                }}
              />
            </button>
          );
        })}
      </div>
    </figure>
  );
}
