// Export helpers: annotated PGN, share links (spec Section 11).
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { GameReview } from '@/lib/types';
import { CLASS_NAG } from '@/lib/constants';
import { plyFeedback } from '@/analysis/feedback';
import type { Locale } from '@/i18n';
import { classificationLabel } from '@/i18n/helpers';

/** Build an annotated PGN with [%eval], [%clk] and classification comments + NAGs. */
export function buildAnnotatedPgn(review: GameReview, locale: Locale = 'en'): string {
  const headers = { ...review.headers };
  if (!headers.Event) headers.Event = 'Game Review';
  const headerLines = Object.entries(headers)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `[${k} "${String(v).replace(/"/g, '')}"]`)
    .join('\n');

  const parts: string[] = [];
  const startTurn = review.plies[0]?.fen.split(' ')[1] ?? 'w';
  let moveNo = Number(review.plies[0]?.fen.split(' ')[5] ?? '1');
  for (let i = 1; i < review.plies.length; i++) {
    const ply = review.plies[i];
    if (!ply.san) continue;
    const isWhiteMove = ply.color === 'w';
    if (isWhiteMove || i === 1) {
      parts.push(`${moveNo}.`);
      if (!isWhiteMove && i === 1) parts[parts.length - 1] = `${moveNo}...`;
    }
    let token = ply.san;
    const nag = ply.classification ? CLASS_NAG[ply.classification] : undefined;
    if (nag) token += ` $${nag}`;
    const annotations: string[] = [];
    // As Lichess writes it. A finished mate has no evaluation.
    if (ply.mate !== 0) {
      const value = ply.mate === undefined ? (ply.evalWhiteCp / 100).toFixed(2) : `#${ply.mate}`;
      annotations.push(`[%eval ${value}]`);
    }
    if (ply.clockMs !== undefined) {
      const totalSec = Math.floor(ply.clockMs / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      annotations.push(`[%clk ${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}]`);
    }
    token += ` {${annotations.join(' ')}`;
    if (ply.classification) {
      token += ` ${classificationLabel(locale, ply.classification)}.`;
      token += ` ${plyFeedback(review.plies[i - 1], ply, locale).replace(/[{}]/g, '')}`;
    }
    token += '}';
    parts.push(token);
    if (!isWhiteMove) moveNo++;
    void startTurn;
  }
  parts.push(review.headers.Result ?? '*');
  return `${headerLines}\n\n${parts.join(' ')}\n`;
}

export function shareUrlForPgn(pgn: string, origin: string): string {
  return `${origin}/review#pgn=${compressToEncodedURIComponent(pgn)}`;
}

/**
 * Share-link budget: a fragment may identify ONE bounded game. The cap
 * sits far above any legitimate single-game PGN (a long game with
 * comments is a few tens of KB) while stopping a crafted link from
 * making the recipient's browser decompress, parse and auto-analyze an
 * unbounded payload on page load (security audit 2026-11-02,
 * share-link-unbounded-pgn-autoload).
 */
export const MAX_SHARE_PGN_CHARS = 200_000;

export function pgnFromShareHash(hash: string): string | null {
  const m = hash.match(/[#&]pgn=([^&]+)/);
  // shortcut: real games pack to half their size, so this never refuses one, but a
  // crafted link can still unpack large. Stop inside the unpacker if that is abused.
  if (!m || m[1].length > MAX_SHARE_PGN_CHARS * 0.6) return null;
  try {
    const pgn = decompressFromEncodedURIComponent(m[1]);
    if (!pgn || pgn.length > MAX_SHARE_PGN_CHARS) return null;
    return pgn;
  } catch {
    return null;
  }
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
