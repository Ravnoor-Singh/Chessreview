'use client';

import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import Button from '@/components/ui/Button';
import PieceImage from '@/components/board/Piece';
import { preloadPieceSet } from '@/lib/pieces';
import { moveFocus } from '@/lib/tabs';
import { useSettingsStore } from '@/store/settingsStore';
import { t as translate, type Locale, type MessageKey } from '@/i18n';
import { useMessages } from '@/i18n/useMessages';
import { validateFen } from '@/parsers/fen';
import { fenToSquares, possibleCastling, validatePosition, type Turn } from '@/vision/validate';

export interface BoardEditorProps {
  /** A '?' as the side to move asks the user to choose it first. */
  initialFen: string;
  onDone: (fen: string) => void;
  onCancel: () => void;
  /**
   * Optional per-square highlight (screenshot review step): 'low' renders
   * an orange ring, 'uncertain' a yellow ring. Keyed by square name ('e4').
   * The squares are also listed in words; editing a square clears its mark.
   */
  highlightSquares?: Record<string, 'low' | 'uncertain'>;
  /** Label for the confirm button (default 'Done'; the screenshot review
   *  step passes 'Analyze this position'). */
  confirmLabel?: string;
  /** Optional callback fired whenever the edited FEN changes. */
  onFenChange?: (fen: string) => void;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const PIECE_TYPES = ['K', 'Q', 'R', 'B', 'N', 'P'] as const;
const PIECE_NAME_KEY: Record<string, MessageKey> = {
  K: 'pieces.king',
  Q: 'pieces.queen',
  R: 'pieces.rook',
  B: 'pieces.bishop',
  N: 'pieces.knight',
  P: 'pieces.pawn',
};
type PieceCode = string; // e.g. 'wP', 'bK' (cburnett file names)
type CastlingKey = 'K' | 'Q' | 'k' | 'q';

type BoardMap = Record<string, PieceCode>; // square ('a8') -> piece code

function parseFenParts(fen: string): {
  board: BoardMap;
  turn: Turn;
  castling: Record<CastlingKey, boolean>;
} | null {
  const parts = fen.trim().split(/\s+/);
  const castlingStr = parts[2] ?? '-';
  const castling = {
    K: castlingStr.includes('K'),
    Q: castlingStr.includes('Q'),
    k: castlingStr.includes('k'),
    q: castlingStr.includes('q'),
  };
  const turn = parts[1] === 'b' || parts[1] === '?' ? parts[1] : 'w';
  try {
    const chess = new Chess(fen);
    const board: BoardMap = {};
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq) board[sq.square] = sq.color + sq.type.toUpperCase();
      }
    }
    return { board, turn, castling };
  } catch {
    // chess.js rejects structurally illegal FENs (e.g. a board with no
    // kings). The editor exists to FIX such positions, so fall back to a
    // manual placement parse; validatePosition below reports the problem
    // and keeps Done disabled until it is fixed.
    const rows = (parts[0] ?? '').split('/');
    if (rows.length !== 8) return null;
    const board: BoardMap = {};
    for (let r = 0; r < 8; r++) {
      let file = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) {
          file += Number(ch);
          continue;
        }
        if (!'pnbrqkPNBRQK'.includes(ch) || file > 7) return null;
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        board[`${FILES[file]}${8 - r}`] = color + ch.toUpperCase();
        file += 1;
      }
      if (file !== 8) return null;
    }
    return { board, turn, castling };
  }
}

const START_PARTS = parseFenParts(START_FEN) ?? {
  board: {} as BoardMap,
  turn: 'w' as const,
  castling: { K: true, Q: true, k: true, q: true },
};

function placement(board: BoardMap): string {
  const rows: string[] = [];
  for (let rank = 8; rank >= 1; rank--) {
    const row = FILES.map((file) => {
      const piece = board[`${file}${rank}`];
      if (!piece) return '1';
      return piece[0] === 'w' ? piece[1] : piece[1].toLowerCase();
    });
    rows.push(row.join('').replace(/1+/g, (empty) => String(empty.length)));
  }
  return rows.join('/');
}

/** Why this position cannot be analyzed, or null when it can. */
function findProblem(fen: string, turn: Turn, locale: Locale): string | null {
  if (turn !== '?') {
    const v = validateFen(fen, locale);
    return v.valid ? null : v.error;
  }
  const { errors } = validatePosition(fenToSquares(fen), turn, locale);
  return errors.join(' ') || translate(locale, 'editor.chooseSideToMove');
}

export default function BoardEditor({
  initialFen,
  onDone,
  onCancel,
  highlightSquares,
  confirmLabel,
  onFenChange,
}: BoardEditorProps) {
  // Warm the active piece set's cache (the palette + board render it).
  const { t, locale } = useMessages();
  const pieceSet = useSettingsStore((s) => s.settings.pieceSet);
  useEffect(() => {
    preloadPieceSet(pieceSet);
  }, [pieceSet]);

  const initial = useMemo(() => parseFenParts(initialFen) ?? START_PARTS, [initialFen]);
  const [board, setBoard] = useState<BoardMap>(initial.board);
  const [turn, setTurn] = useState<Turn>(initial.turn);
  const [castling, setCastling] = useState<Record<CastlingKey, boolean>>(initial.castling);
  const [selected, setSelected] = useState<PieceCode | 'eraser' | null>('wP');
  const [flipped, setFlipped] = useState(false);
  /** The square that Tab leads to; arrow keys move on from there. */
  const [tabStop, setTabStop] = useState('a8');
  const [edited, setEdited] = useState<ReadonlySet<string>>(new Set());

  // Rights the board makes impossible are left out, so moving a king or rook
  // away also takes its castling right away.
  const { fen, rights } = useMemo(() => {
    const pieces = placement(board);
    const wanted = (['K', 'Q', 'k', 'q'] as const).filter((k) => castling[k]).join('');
    const rights = possibleCastling(wanted, fenToSquares(pieces));
    const position = [pieces, turn, rights].join(' ');
    // En passant and the counters only still apply to the unchanged position.
    const given = initialFen.trim().split(/\s+/);
    const same = given.length === 6 && given.slice(0, 3).join(' ') === position;
    return { fen: `${position} ${same ? given.slice(3).join(' ') : '- 0 1'}`, rights };
  }, [board, turn, castling, initialFen]);
  const possible = useMemo(() => possibleCastling('KQkq', fenToSquares(fen)), [fen]);
  const error = useMemo(() => findProblem(fen, turn, locale), [fen, turn, locale]);
  const highlightOf = (square: string) =>
    edited.has(square) ? undefined : highlightSquares?.[square];
  const toCheck = Object.keys(highlightSquares ?? {}).filter((square) => highlightOf(square));

  useEffect(() => {
    onFenChange?.(fen);
  }, [fen, onFenChange]);

  const pieceWords = (piece: PieceCode) => ({
    color: t(piece[0] === 'w' ? 'common.whiteLower' : 'common.blackLower'),
    piece: t(PIECE_NAME_KEY[piece[1]]),
  });

  const placeAt = (square: string) => {
    setEdited((prev) => new Set(prev).add(square));
    setBoard((prev) => {
      const next = { ...prev };
      if (selected === 'eraser' || selected === null) {
        if (selected === 'eraser') delete next[square];
        return selected === 'eraser' ? next : prev;
      }
      next[square] = selected;
      return next;
    });
  };

  const removeAt = (square: string) => {
    setEdited((prev) => new Set(prev).add(square));
    setBoard((prev) => {
      if (!(square in prev)) return prev;
      const next = { ...prev };
      delete next[square];
      return next;
    });
  };

  const loadParts = (parts: typeof START_PARTS) => {
    setEdited(new Set(Object.keys(highlightSquares ?? {})));
    setBoard(parts.board);
    setTurn(parts.turn);
    setCastling(parts.castling);
  };

  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const files = flipped ? [...FILES].reverse() : [...FILES];

  return (
    <div className="rounded-base bg-panel p-4">
      <h2 className="text-base font-bold text-ink">{t('editor.title')}</h2>
      <p className="mt-0.5 text-xs text-muted">{t('editor.hint')}</p>

      {/* Palette */}
      <div className="mt-3 space-y-1.5" role="group" aria-label={t('editor.piecePalette')}>
        {(['w', 'b'] as const).map((color) => (
          <div key={color} className="flex flex-wrap items-center gap-1">
            {PIECE_TYPES.map((type) => {
              const code = `${color}${type}`;
              const active = selected === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelected(code)}
                  aria-pressed={active}
                  aria-label={t('editor.placePiece', pieceWords(code))}
                  className={`h-10 w-10 rounded p-0.5 transition-colors ${
                    active
                      ? 'bg-boardlight ring-4 ring-accent'
                      : 'bg-boarddark hover:brightness-110'
                  }`}
                >
                  <span className="pointer-events-none block h-full w-full [&_img]:h-full [&_img]:w-full">
                    <PieceImage piece={code} />
                  </span>
                </button>
              );
            })}
            {color === 'b' && (
              <button
                type="button"
                onClick={() => setSelected('eraser')}
                aria-pressed={selected === 'eraser'}
                className={`ml-1 h-10 rounded px-3 text-sm font-semibold transition-colors ${
                  selected === 'eraser'
                    ? 'bg-dangerbg text-danger ring-2 ring-danger'
                    : 'bg-panel2 text-ink hover:bg-hover'
                }`}
              >
                {t('editor.eraser')}
              </button>
            )}
          </div>
        ))}
      </div>

      {toCheck.length > 0 && (
        <p className="mt-3 text-sm font-semibold text-ink">
          {t('editor.squaresToCheck', { count: toCheck.length, squares: toCheck.join(', ') })}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-5">
        {/* Mini board */}
        <div
          className="grid aspect-square w-80 max-w-full sm:w-96 shrink-0 select-none grid-cols-8 grid-rows-8 overflow-hidden rounded border border-line"
          role="grid"
          aria-label={t('editor.boardLabel')}
          onKeyDown={(e) => moveFocus(e, '[role="gridcell"]', 8)}
        >
          {ranks.map((rank) => (
            <div key={rank} role="row" className="contents">
              {files.map((file) => {
                const square = `${file}${rank}`;
                const piece = board[square];
                const fileIdx = FILES.indexOf(file as (typeof FILES)[number]);
                const isLight = (fileIdx + rank) % 2 === 1;
                const highlight = highlightOf(square);
                const label = piece
                  ? t('engine.squareWithPiece', { square, ...pieceWords(piece) })
                  : t('editor.squareEmpty', { square });
                return (
                  <button
                    key={square}
                    type="button"
                    role="gridcell"
                    data-square={square}
                    tabIndex={square === tabStop ? 0 : -1}
                    onFocus={() => setTabStop(square)}
                    aria-label={highlight ? t('editor.uncertainSquare', { square: label }) : label}
                    data-highlight={highlight ?? undefined}
                    onClick={() => placeAt(square)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      removeAt(square);
                    }}
                    className={`relative flex items-center justify-center ${
                      isLight ? 'bg-boardlight' : 'bg-boarddark'
                    } hover:brightness-110 ${
                      highlight === 'low'
                        ? 'shadow-[inset_0_0_0_3px_#f97316]'
                        : highlight === 'uncertain'
                          ? 'shadow-[inset_0_0_0_3px_#eab308]'
                          : ''
                    }`}
                  >
                    {piece && (
                      <span className="pointer-events-none block h-[92%] w-[92%] [&_img]:h-full [&_img]:w-full">
                        <PieceImage piece={piece} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Controls */}
        <div className="min-w-[220px] flex-1 space-y-4">
          <fieldset>
            <legend className="text-xs font-semibold text-muted">{t('editor.sideToMove')}</legend>
            <div className="mt-1.5 flex gap-1">
              {(['w', 'b'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTurn(c)}
                  aria-pressed={turn === c}
                  className={`rounded-base border px-3 py-1.5 text-sm font-semibold ${
                    turn === c
                      ? 'bg-panel2 text-ink ring-2 ring-accent'
                      : 'text-muted hover:bg-hover'
                  }`}
                >
                  {c === 'w' ? t('editor.whiteKingName') : t('editor.blackKingName')}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-muted">
              {t('editor.castlingRights')}
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
              {(
                [
                  ['K', t('editor.castleWhiteShort')],
                  ['Q', t('editor.castleWhiteLong')],
                  ['k', t('editor.castleBlackShort')],
                  ['q', t('editor.castleBlackLong')],
                ] as [CastlingKey, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-1.5 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:text-muted"
                >
                  <input
                    type="checkbox"
                    checked={rights.includes(key)}
                    disabled={!possible.includes(key)}
                    onChange={(e) => setCastling((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="h-4 w-4 accent-accent"
                  />
                  {label} <span className="font-mono text-xs text-muted">({key})</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                loadParts({ board: {}, turn, castling: { K: false, Q: false, k: false, q: false } })
              }
            >
              {t('editor.clearBoard')}
            </Button>
            <Button variant="secondary" onClick={() => loadParts(START_PARTS)}>
              {t('editor.startPosition')}
            </Button>
            <Button variant="secondary" onClick={() => setFlipped((f) => !f)}>
              {t('editor.flipBoard')}
            </Button>
          </div>

          <div>
            <p className="break-all rounded bg-panel2 px-2.5 py-2 font-mono text-xs leading-relaxed text-muted">
              {fen}
            </p>
            {error ? (
              <p role="alert" className="mt-2 text-sm text-danger">
                {error}
              </p>
            ) : (
              <p className="mt-2 text-sm text-accent">{t('editor.positionValid')}</p>
            )}
          </div>

          <div className="flex gap-2">
            <Button disabled={error !== null} onClick={() => onDone(fen)}>
              {confirmLabel ?? t('editor.done')}
            </Button>
            <Button variant="secondary" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
