// Regression tests for the chess rules and notation problems found in the
// audit of December 2026.
import { Chess } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import { kindFromTerminationPhrase, resolveTermination } from '@/analysis/termination';
import { retryVerdict } from '@/analysis/retry';
import { buildOpeningIndex, findOpening } from '@/analysis/openings';
import { analyzeGame, LiveSession } from '@/engine/analyzer';
import { parseInfoLine } from '@/engine/uci';
import type { StockfishClient } from '@/engine/stockfish.worker';
import { buildAnnotatedPgn } from '@/lib/export';
import type { EngineLine } from '@/lib/types';
import { validateFen } from '@/parsers/fen';
import { parsePgn } from '@/parsers/pgn';

const MID = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

/** Answers every search with `score` for the side to move. */
function fakeEngine(score: (fen: string) => Partial<EngineLine> = () => ({ scoreCp: 20 })) {
  const searched: string[] = [];
  const client = {
    newGame: async () => {},
    stop: () => {},
    analyze: async ({ fen, depth }: { fen: string; depth: number }) => {
      searched.push(fen);
      const move = new Chess(fen).moves({ verbose: true })[0];
      const line = { multipv: 1, depth, pv: [move.from + move.to], ...score(fen) };
      return { best: line.pv[0], lines: [line], stopped: false };
    },
  };
  return { searched, client: client as unknown as StockfishClient };
}

async function analyze(pgn: string, engine = fakeEngine(), openingIndex = null as never) {
  const review = await analyzeGame(
    engine.client,
    parsePgn(pgn)[0],
    { name: 'Fake', mode: 'single' },
    { depth: 12, movetimeMs: 100, multiPv: 1, openingIndex, token: { cancelled: false } },
  );
  return review!;
}

describe('how a game ended', () => {
  it.each([
    ['magnus1975 won by resignation', 'resignation'],
    ['Player50 won on time', 'timeout'],
    ['ChessMate99 won by resignation', 'resignation'],
    ['stalemate_king won - game abandoned', 'abandonment'],
    ['Bob won by checkmate', 'checkmate'],
    ['Game drawn by agreement', 'agreement'],
    ['Game drawn by timeout vs insufficient material', 'timeout-vs-insufficient-material'],
    ['Time forfeit', 'timeout'],
  ])('%s: the name of a player is not a reason', (tag, kind) => {
    expect(kindFromTerminationPhrase(tag)?.kind).toBe(kind);
  });

  it('a decisive result is never turned into a draw', () => {
    const of = (over: object) => resolveTermination({ finalFen: MID, result: '1-0', ...over });
    expect(of({ meta: { terminationTag: 'drawn by repetition' } }).winner).toBe('white');
    // Nobody claimed the draw: the player resigned in the repeated position.
    expect(of({ fens: [MID, MID, MID] })).toMatchObject({ kind: 'resignation', winner: 'white' });
  });
});

describe('reading a game', () => {
  const withFen = (fen: string, moves = '*') =>
    parsePgn(`[Event "T"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n${moves}\n`)[0];

  it('a missing knight does not make a position Chess960', () => {
    const fen = 'r1bqkbnr/pppppppp/2n5/8/8/2N5/PPPPPPPP/R1BQKBNR w KQkq - 2 2';
    expect(withFen(fen, '2. e4 e5 *').isChess960).toBeUndefined();
    expect(validateFen(fen).valid).toBe(true);
    expect(validateFen('bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w - - 0 1').valid).toBe(false);
  });

  it('an en passant square without a pawn behind it is dropped', () => {
    const fen = 'rnbqkbnr/pppppppp/8/4P3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    expect(validateFen(fen)).toEqual({ valid: true, fen: fen.replace('d6', '-') });
    expect(withFen(fen, '3. Nf3 *').startFen).toBe(fen.replace('d6', '-'));
    expect(() => withFen(fen, '3. exd6 *')).toThrow(/exd6/);
    const real = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    expect(withFen(real, '3. exd6 *').moves).toEqual(['exd6']);
  });

  it('a skipped move ends the readable part of the game', () => {
    const [game] = parsePgn('1. e4 e5 2. -- Nc6 3. Bc4 *');
    expect(game.moves).toEqual(['e4', 'e5']);
    expect(game.parseError).toMatchObject({ san: '--', validMoves: 2 });
  });

  it('a bracket in a tag does not swallow the next game', () => {
    const game = (event: string) => `[Event "${event}"]\n[White "A {x"]\n\n1. e4 *\n\n`;
    expect(parsePgn(game('Open (round 1') + game('Two') + game('Three;'))).toHaveLength(3);
  });
});

describe('analysis', () => {
  const REPEATED =
    '[Event "T"]\n[Result "1-0"]\n\n1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 e5 1-0\n';

  it('searches a repeated position when the game went on', async () => {
    const engine = fakeEngine();
    const review = await analyze(REPEATED, engine);
    expect(engine.searched).toHaveLength(review.plies.length);
    expect(review.plies[8].lines).not.toHaveLength(0);
  });

  it('searches a position with 50 quiet moves when the game went on', async () => {
    const fen = 'r3k3/8/8/8/8/8/8/R3K3 w - - 99 80';
    const pgn = `[Event "T"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n80. Ra2 Ra7 81. Ra3 *\n`;
    const review = await analyze(pgn);
    expect(review.plies.map((p) => p.lines.length)).toEqual([1, 1, 1, 0]);
  });

  it('calls every move up to the last known position book', async () => {
    const index = buildOpeningIndex([
      { eco: 'B00', name: "King's Pawn", pgn: '1. e4' },
      { eco: 'B90', name: 'Najdorf', pgn: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6' },
    ]);
    const pgn = '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. h4 *';
    const review = await analyze(pgn, fakeEngine(), index as never);
    const book = review.plies.filter((p) => p.classification === 'book').map((p) => p.ply);
    expect(book).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(review.opening?.leftBookAtPly).toBe(11);
  });

  it('does not take a bound for a score', () => {
    const line = 'info depth 20 seldepth 30 multipv 1 score cp 35 nodes 9 nps 9 pv e2e4';
    expect(parseInfoLine(line)?.scoreCp).toBe(35);
    expect(parseInfoLine(line.replace('cp 35', 'cp 35 lowerbound'))).toBeNull();
    expect(parseInfoLine(line.replace('cp 35', 'cp 35 upperbound'))).toBeNull();
  });
});

describe('trying a move again', () => {
  const line = (uci: string, score: Partial<EngineLine>) =>
    ({ multipv: 1, depth: 18, pv: [uci], ...score }) as EngineLine;

  it('counts a missed mate, and accepts another way to mate', () => {
    const lines = [
      line('a1a8', { scoreMate: 2 }),
      line('b1b8', { scoreMate: 4 }),
      line('c1c2', { scoreCp: 30 }),
    ];
    expect(retryVerdict(lines, 'a1a8')).toBe('best');
    expect(retryVerdict(lines, 'b1b8')).toBe('better');
    expect(retryVerdict(lines, 'c1c2')).toBe('again');
    expect(retryVerdict(lines, 'h2h3')).toBe('again');
  });

  it('does not praise a move that loses to a mate when all others hold', () => {
    const lines = [line('a1a2', { scoreCp: -20 }), line('b1b2', { scoreMate: -3 })];
    expect(retryVerdict(lines, 'b1b2')).toBe('again');
  });
});

describe('the exported PGN', () => {
  it.each([
    ['a normal game', '[White "Ann"]\n[Black "Bob"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *'],
    [
      'a game that Black starts',
      '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 7"]\n[Result "*"]\n\n7... Kd7 8. e4 Kd6 *',
    ],
    ['a mate', '[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'],
  ])('%s reads back the same', async (_what, pgn) => {
    const review = await analyze(pgn);
    const before = parsePgn(pgn)[0];
    const after = parsePgn(buildAnnotatedPgn(review))[0];
    expect(after).toMatchObject({
      moves: before.moves,
      startFen: before.startFen,
      result: before.result,
    });
    expect(after.parseError).toBeUndefined();
  });

  it('writes evaluations the way other programs read them', async () => {
    const mate = (fen: string) => (fen.includes(' b ') ? { scoreMate: -3 } : { scoreCp: 125 });
    const pgn = buildAnnotatedPgn(await analyze('1. e4 e5 *', fakeEngine(mate)));
    expect(pgn).toContain('[%eval #3]');
    expect(pgn).toContain('[%eval 1.25]');
    const mated = buildAnnotatedPgn(await analyze('[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'));
    expect(mated.match(/%eval/g)).toHaveLength(3); // nothing to say about the mate itself
  });
});

describe('text around a game', () => {
  it.each(['; exported by X', '{exported by X}', '% escaped'])(
    '"%s" before the tags is not a game',
    (text) => {
      const games = parsePgn(`${text}\n[Event "x"]\n\n1. e4 e5 *`);
      expect(games).toHaveLength(1);
      expect(games[0].moves).toHaveLength(2);
    },
  );

  it('a comment before the moves does not join two games', () => {
    const game = (name: string) => `[White "${name}"]\n\n{Intro} 1. e4 e5 1-0\n\n`;
    expect(parsePgn(game('A') + game('B')).map((g) => g.headers.White)).toEqual(['A', 'B']);
  });
});

describe('a position nobody claimed a draw in', () => {
  it('is still analyzed after fifty moves', async () => {
    const { searched, client } = fakeEngine();
    const live = new LiveSession(client);
    const lines = await live.start('8/8/8/4k3/8/8/4Q3/4K3 w - - 100 80', 1, () => {});
    expect(lines).toHaveLength(1);
    expect(searched).toHaveLength(1);
  });
});

describe('the opening book', () => {
  it('does not call moves back to an earlier position book moves', () => {
    const index = buildOpeningIndex([{ eco: 'C20', name: "King's Pawn Game", pgn: '1. e4 e5' }]);
    const { fens } = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Ng1 Nb8 *')[0];
    expect(findOpening(fens, index)?.matchedPly).toBe(2);
  });

  it('is loaded again after a failure instead of staying empty', async () => {
    vi.resetModules();
    const { loadOpeningIndex } = await import('@/analysis/openings');
    const fetchFn = vi.fn(async () => new Response('no', { status: 503 }));
    vi.stubGlobal('fetch', fetchFn);
    await expect(loadOpeningIndex()).rejects.toThrow();
    fetchFn.mockImplementation(async () => new Response('eco\tname\tpgn\nA00\tX\t1. a3\n'));
    expect((await loadOpeningIndex()).size).toBe(1);
    vi.unstubAllGlobals();
  });
});
