import type { EngineLine } from '@/lib/types';
import { winProbForScore } from './winProbability';

/** Judges a second try against the engine's lines for the position. */
export function retryVerdict(
  lines: readonly EngineLine[],
  uci: string,
): 'best' | 'better' | 'again' {
  const [best] = lines;
  if (best?.pv[0] === uci) return 'best';
  const played = lines.find((line) => line.pv[0] === uci);
  if (!played) return 'again';
  const lost =
    winProbForScore(best.scoreCp, best.scoreMate) -
    winProbForScore(played.scoreCp, played.scoreMate);
  return lost <= 5 ? 'better' : 'again';
}
