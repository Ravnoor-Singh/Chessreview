import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import ImageInput from '@/components/input/ImageInput';
import { recognizeScreenshot } from '@/vision/client';
import { fenToSquares } from '@/vision/validate';
import type { SquareResult } from '@/vision/types';

vi.mock('@/vision/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  recognizeScreenshot: vi.fn(),
}));

const mockRecognize = vi.mocked(recognizeScreenshot);
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// 180° rotation: each side's pieces travel with it — White's back rank is
// now on rank 8 (still uppercase), Black's on rank 1 (still lowercase).
// Neither king is at home any more, so no castling right can survive.
const FLIPPED_FEN = 'RNBKQBNR/PPPPPPPP/8/8/8/8/pppppppp/rnbkqbnr w - - 0 1';
/** The side to move is unknown until the user chooses it. */
const undecided = (fen: string) => fen.replace(' w ', ' ? ');

function startSquares(lowIndex = 52): SquareResult[] {
  const pieces = fenToSquares(START_FEN);
  return pieces.map((piece, i) => ({ piece, confidence: i === lowIndex ? 0.5 : 0.95 }));
}

function okOutcome(meanConfidence: number, squares = startSquares()) {
  return {
    outcome: {
      status: 'ok' as const,
      result: {
        board: { x: 24, y: 24, size: 512, confidence: 0.9 },
        squares,
        meanConfidence,
      },
      detectMs: 40,
      recognizeMs: 90,
      path: 'rect' as const,
    },
    totalMs: 1234,
  };
}

function chooseFile(container: HTMLElement) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File(['fake-png-bytes'], 'board.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
}

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
  URL.revokeObjectURL = vi.fn();
});

beforeEach(() => {
  mockRecognize.mockReset();
});

describe('ImageInput screenshot recognition flow', () => {
  it('idle state shows the privacy line, the Beta label, and the manual path', () => {
    const onOpenEditor = vi.fn();
    render(<ImageInput onOpenEditor={onOpenEditor} />);
    expect(screen.getByText(/Images never leave your device/)).toBeInTheDocument();
    // Beta was restored in Round 2 Prompt 8 under the spec's label rule:
    // real screenshots measure 100% (≥95% needed) but photographs of
    // physical boards measure ~29% (< the 85% needed to drop the label).
    expect(screen.getByText('Beta')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /set up a position manually/ }));
    expect(onOpenEditor).toHaveBeenCalledTimes(1);
  });

  it('recognized: review step shows confidence, highlights, prefilled editor; swap flips; analyze routes the FEN', async () => {
    mockRecognize.mockResolvedValue(okOutcome(0.94));
    const onAnalyzeFen = vi.fn();
    const { container } = render(<ImageInput onOpenEditor={vi.fn()} onAnalyzeFen={onAnalyzeFen} />);
    chooseFile(container);

    // Review step: overall confidence + timing, editor prefilled with the
    // recognized FEN, low-confidence square (e2 @ 0.5) ringed 'low'.
    expect(await screen.findByText(/Recognition confidence:/)).toBeInTheDocument();
    expect(screen.getByText('94%')).toBeInTheDocument();
    expect(screen.getByText(undecided(START_FEN))).toBeInTheDocument();
    const lowCell = container.querySelector('[data-highlight="low"]');
    expect(lowCell?.getAttribute('aria-label')).toMatch(/^e2/);
    // Mean confidence 0.94 >= 0.9: no low-confidence warning banner.
    expect(screen.queryByText(/Recognition confidence is low/)).not.toBeInTheDocument();

    // Swap orientation: editor remounts with the 180°-rotated position and
    // the low-confidence ring follows the square (e2 -> d7).
    fireEvent.click(screen.getByRole('button', { name: '♔ White' }));
    fireEvent.click(screen.getByRole('button', { name: /Swap orientation/ }));
    expect(await screen.findByText(FLIPPED_FEN)).toBeInTheDocument();
    const flippedLow = container.querySelector('[data-highlight="low"]');
    expect(flippedLow?.getAttribute('aria-label')).toMatch(/^d7/);

    // The only path into analysis is the editor's confirm button.
    fireEvent.click(screen.getByRole('button', { name: 'Analyze this position' }));
    expect(onAnalyzeFen).toHaveBeenCalledWith(FLIPPED_FEN);
  });

  it('low mean confidence shows the check-every-highlighted-square warning', async () => {
    mockRecognize.mockResolvedValue(okOutcome(0.72));
    const { container } = render(<ImageInput onOpenEditor={vi.fn()} onAnalyzeFen={vi.fn()} />);
    chooseFile(container);
    expect(await screen.findByText(/Recognition confidence is low/)).toBeInTheDocument();
    expect(screen.getByText('72%')).toBeInTheDocument();
  });

  it('detection failure: clear message and an empty editor beside the image', async () => {
    mockRecognize.mockResolvedValue({
      outcome: { status: 'not-found' as const, detectMs: 55 },
      totalMs: 800,
    });
    const { container } = render(<ImageInput onOpenEditor={vi.fn()} onAnalyzeFen={vi.fn()} />);
    chooseFile(container);
    expect(await screen.findByText(/No board could be detected in this image/)).toBeInTheDocument();
    // Empty editor is offered (its FEN line shows the empty board), and the
    // uploaded image stays visible for comparison.
    expect(screen.getByText('8/8/8/8/8/8/8/8 ? - - 0 1')).toBeInTheDocument();
    expect(screen.getByAltText(/Uploaded board screenshot/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze this position' })).toBeDisabled();
  });

  it('worker error surfaces a message, not a fake position', async () => {
    mockRecognize.mockRejectedValue(new Error('worker exploded'));
    const { container } = render(<ImageInput onOpenEditor={vi.fn()} onAnalyzeFen={vi.fn()} />);
    chooseFile(container);
    expect(await screen.findByText(/Recognition failed: worker exploded/)).toBeInTheDocument();
    expect(screen.queryByText(/Recognition confidence:/)).not.toBeInTheDocument();
  });
});

const analyze = () => screen.getByRole('button', { name: 'Analyze this position' });
const castling = (name: string) => screen.getByRole('checkbox', { name: new RegExp(name) });
/** Start a run with these squares and wait for the review step. */
async function recognized(fen: string, uncertain: Record<number, number> = {}) {
  const squares = fenToSquares(fen).map((piece, i) => ({
    piece,
    confidence: uncertain[i] ?? 0.95,
  }));
  mockRecognize.mockResolvedValue(okOutcome(0.94, squares));
  const onAnalyzeFen = vi.fn();
  const view = render(<ImageInput onOpenEditor={vi.fn()} onAnalyzeFen={onAnalyzeFen} />);
  chooseFile(view.container);
  await screen.findByText(/Recognition confidence:/);
  return { ...view, onAnalyzeFen };
}

describe('what a screenshot cannot show', () => {
  it('names the assumptions and waits until the side to move is chosen', async () => {
    const { onAnalyzeFen } = await recognized(START_FEN);
    expect(screen.getByText('What a screenshot cannot show')).toBeInTheDocument();
    expect(screen.getByText(/En passant, repetition and the fifty-move/)).toBeInTheDocument();
    expect(analyze()).toBeDisabled();
    expect(screen.getByText('Choose whose move it is.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '♚ Black' }));
    fireEvent.click(castling('White O-O \\(K\\)'));
    fireEvent.click(analyze());
    expect(onAnalyzeFen).toHaveBeenCalledWith(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b Qkq - 0 1',
    );
  });

  it('a board seen from Black’s side gets its castling rights after the swap', async () => {
    await recognized('RNBKQBNR/PPPPPPPP/8/8/8/8/pppppppp/rnbkqbnr w - - 0 1');
    fireEvent.click(screen.getByRole('button', { name: /Swap orientation/ }));
    expect(await screen.findByText(undecided(START_FEN))).toBeInTheDocument();
  });

  it('a king in check is only a problem when the other side is to move', async () => {
    await recognized('4k3/4R3/8/8/8/8/8/4K3 w - - 0 1');
    expect(screen.queryByText(/side not to move is in check/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '♔ White' }));
    expect(screen.getByText(/side not to move is in check/)).toBeInTheDocument();
    expect(analyze()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '♚ Black' }));
    expect(analyze()).toBeEnabled();
  });

  it('drops a castling right when its rook is removed', async () => {
    await recognized(START_FEN);
    expect(castling('White O-O \\(K\\)')).toBeChecked();
    fireEvent.contextMenu(screen.getByRole('gridcell', { name: /^h1/ }));
    expect(castling('White O-O \\(K\\)')).toBeDisabled();
    expect(castling('White O-O \\(K\\)')).not.toBeChecked();
    expect(screen.getByText(/RNBQKBN1 \? Qkq/)).toBeInTheDocument();
  });

  it('lists the uncertain squares, in words too, until each has been edited', async () => {
    const { container } = await recognized(START_FEN, { 52: 0.5, 35: 0.7 });
    expect(screen.getByText('Check 2 uncertain squares: d4, e2')).toBeInTheDocument();
    const e2 = screen.getByRole('gridcell', { name: /^e2.*not certain/ });
    fireEvent.click(e2); // the white pawn is the selected piece
    expect(screen.getByText('Check 1 uncertain square: d4')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-highlight]')).toHaveLength(1);
  });
});

describe('cancel and clean up', () => {
  it('cancels a running recognition', async () => {
    mockRecognize.mockImplementation(() => new Promise(() => {}));
    const { container } = render(<ImageInput onOpenEditor={vi.fn()} />);
    chooseFile(container);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockRecognize.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set up a position manually/ })).toBeInTheDocument();
  });

  it('stops the work and frees the picture when the user leaves', () => {
    mockRecognize.mockImplementation(() => new Promise(() => {}));
    vi.mocked(URL.revokeObjectURL).mockClear();
    const { container, unmount } = render(<ImageInput onOpenEditor={vi.fn()} />);
    chooseFile(container);
    unmount();
    expect(mockRecognize.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-preview');
  });

  it('does not show a picture that has not passed the checks', async () => {
    let fail!: (e: Error) => void;
    mockRecognize.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
    const { container } = render(<ImageInput onOpenEditor={vi.fn()} />);
    chooseFile(container);
    expect(screen.queryByAltText(/Uploaded/)).not.toBeInTheDocument();
    fail(new Error('too large'));
    expect(await screen.findByRole('alert')).toHaveTextContent('too large');
    expect(screen.queryByAltText(/Uploaded/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set up a position manually/ })).toBeInTheDocument();
  });
});
