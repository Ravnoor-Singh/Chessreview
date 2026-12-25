// FEN validation helpers backed by chess.js.

import { Chess, validateFen as chessValidateFen } from 'chess.js';
import { t, type Locale } from '@/i18n';
import {
  fenToSquares,
  possibleCastling,
  possibleEnPassant,
  validatePosition,
} from '@/vision/validate';
import { detectChess960 } from './pgn';

export type FenValidation = { valid: true; fen: string } | { valid: false; error: string };

/**
 * Validate a FEN string. On success returns the normalised FEN as produced
 * by chess.js (canonical spacing / en-passant handling), without castling
 * rights the board makes impossible. Stricter than chess.js on purpose:
 * Stockfish crashes on some illegal positions that chess.js accepts.
 */
export function validateFen(fen: string, locale: Locale = 'en'): FenValidation {
  const trimmed = fen.trim();
  if (!trimmed) return { valid: false, error: t(locale, 'input.fenEmpty') };
  if (detectChess960({}, trimmed)) {
    return { valid: false, error: t(locale, 'termination.chess960Body') };
  }
  const result = chessValidateFen(trimmed);
  // chess.js checks kings and pawns last, so the board is readable by then
  // and validatePosition can explain the problem in the user's language.
  if (!result.ok && !/king|pawn/.test(result.error ?? '')) {
    const detail = result.error?.replace(/^Invalid FEN: /, '');
    return { valid: false, error: [t(locale, 'input.invalidFen'), detail].join(': ') };
  }
  const fields = trimmed.split(/\s+/);
  const squares = fenToSquares(trimmed);
  const { errors } = validatePosition(squares, fields[1] === 'b' ? 'b' : 'w', locale);
  if (errors.length > 0) return { valid: false, error: errors.join(' ') };
  fields[2] = possibleCastling(fields[2], squares);
  fields[3] = possibleEnPassant(fields[3], squares);
  try {
    const chess = new Chess(fields.join(' '));
    return { valid: true, fen: chess.fen() };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : t(locale, 'input.invalidFen'),
    };
  }
}

/** FEN of a completely empty board, White to move. */
export function emptyFen(): string {
  return '8/8/8/8/8/8/8/8 w - - 0 1';
}

/** Side to move in a FEN ('w' by default when the field is missing/bad). */
export function fenTurn(fen: string): 'w' | 'b' {
  const field = fen.trim().split(/\s+/)[1];
  if (field === 'b' || field === 'w') return field;
  try {
    return new Chess(fen).turn();
  } catch {
    return 'w';
  }
}
