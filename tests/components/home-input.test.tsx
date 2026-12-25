import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { openPendingReview } from '@/lib/startReview';

// The real home page: each input tab, its one primary action, and imports
// that can be cancelled or fail.

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const apiError = (message: string, status: number) =>
  json({ error: { code: 'X', message, retryable: false } }, status);

const tab = (name: string | RegExp) => screen.getByRole('tab', { name });
const review = () => screen.getByRole('button', { name: 'Review' });
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const openLink = (value: string) => {
  fireEvent.click(tab('Link / Username'));
  type('Game link or username', value);
  fireEvent.click(review());
};

/** A fetch that never answers, but notices an abort like the real one. */
const hangingFetch = () =>
  vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error));
      }),
  );

beforeEach(() => {
  push.mockReset();
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('tabs', () => {
  it('follow the tab pattern: one stop, arrows, Home/End, labelled panel', () => {
    render(<HomePage />);
    expect(screen.getAllByRole('tab').map((x) => x.tabIndex)).toEqual([0, -1, -1, -1]);
    tab('PGN').focus();
    fireEvent.keyDown(tab('PGN'), { key: 'ArrowLeft' });
    expect(tab('Image')).toHaveFocus();
    fireEvent.keyDown(tab('Image'), { key: 'ArrowRight' });
    expect(tab('PGN')).toHaveFocus();
    fireEvent.keyDown(tab('PGN'), { key: 'End' });
    expect(tab('Image')).toHaveFocus();
    fireEvent.keyDown(tab('Image'), { key: 'Home' });
    expect(tab('PGN')).toHaveFocus();

    fireEvent.click(tab('FEN'));
    const panel = screen.getByRole('tabpanel', { name: 'FEN' });
    expect(tab('FEN')).toHaveAttribute('aria-controls', panel.id);
    expect(within(panel).getByLabelText('FEN position')).toBeInTheDocument();
  });

  it('the Image tab has no general Review button', () => {
    render(<HomePage />);
    fireEvent.click(tab('Image'));
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
  });
});

describe('PGN', () => {
  it('lists every game even when one is damaged, and names the problem when it is picked', () => {
    render(<HomePage />);
    const game = (white: string, moves: string) =>
      `[Event "E"]\n[White "${white}"]\n[Black "Z"]\n\n${moves} *\n\n`;
    type('PGN text', game('Anna', '1. e4') + game('Broken', 'xx yy') + game('Cara', '1. d4'));
    fireEvent.click(review());
    fireEvent.click(screen.getByRole('button', { name: /Broken vs Z/ }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Failed to parse PGN/);
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Cara vs Z/ }));
    expect(openPendingReview()?.pgn).toContain('1. d4');
  });

  it('the list of games goes away when the text or the tab changes', () => {
    render(<HomePage />);
    const two = '[White "A"]\n\n1. e4 *\n\n[White "B"]\n\n1. d4 *';
    for (const leave of [() => type('PGN text', '1. e4'), () => fireEvent.click(tab('FEN'))]) {
      fireEvent.click(tab('PGN'));
      type('PGN text', two);
      fireEvent.click(review());
      expect(screen.getByText(/file has 2 games/)).toBeInTheDocument();
      leave();
      expect(screen.queryByText(/file has 2 games/)).not.toBeInTheDocument();
    }
  });

  it('says so when a PGN has headers but no moves', () => {
    render(<HomePage />);
    type('PGN text', '[Event "a"]\n[White "X"]\n\n*');
    fireEvent.click(review());
    expect(screen.getByRole('alert')).toHaveTextContent('No complete game found');
  });

  it('refuses a text that is too large, and a file before reading it', async () => {
    const { container } = render(<HomePage />);
    type('PGN text', 'x'.repeat(2 * 1024 * 1024 + 1));
    fireEvent.click(review());
    expect(screen.getByRole('alert')).toHaveTextContent(/too large/);
    type('PGN text', '');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    const file = new File(['1. e4'], 'big.pgn');
    Object.defineProperty(file, 'size', { value: 2 * 1024 * 1024 + 1 });
    const read = vi.spyOn(FileReader.prototype, 'readAsText');
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/too large/);
    expect(read).not.toHaveBeenCalled();
  });
});

describe('FEN', () => {
  const CRASHES_ENGINE = '4k3/4R3/8/8/8/8/8/4K3 w - - 0 1';

  it('does not call an unusable FEN valid, and clears the error while typing', () => {
    render(<HomePage />);
    fireEvent.click(tab('FEN'));
    type('FEN position', 'nonsense');
    expect(screen.queryByText(/Valid FEN/)).not.toBeInTheDocument();
    fireEvent.click(review());
    expect(screen.getByRole('alert')).toBeInTheDocument();
    type('FEN position', '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/Valid FEN/)).toBeInTheDocument();
  });

  it.each([
    ['PGN', 'PGN text'],
    ['Link / Username', 'Game link or username'],
  ])('is checked before the review also when it is pasted in the %s tab', (name, label) => {
    render(<HomePage />);
    fireEvent.click(tab(name));
    type(label, CRASHES_ENGINE);
    fireEvent.click(review());
    expect(screen.getByRole('alert')).toHaveTextContent(/in check/);
    expect(push).not.toHaveBeenCalled();
  });
});

describe('imports', () => {
  it('can be cancelled, and then nothing opens', async () => {
    const fetchFn = hangingFetch();
    vi.stubGlobal('fetch', fetchFn);
    render(<HomePage />);
    openLink('https://lichess.org/AbCdEfGh');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(fetchFn.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(await screen.findByText('Import cancelled.')).toBeInTheDocument();
    expect(review()).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
  });

  it('stop when the user edits the link or leaves the tab', async () => {
    const fetchFn = hangingFetch();
    vi.stubGlobal('fetch', fetchFn);
    render(<HomePage />);
    openLink('https://lichess.org/AbCdEfGh');
    type('Game link or username', 'bob');
    expect(fetchFn.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await waitFor(() => expect(review()).toBeEnabled());
    fireEvent.click(review());
    fireEvent.click(tab('PGN'));
    expect(fetchFn.mock.calls[1][1]?.signal?.aborted).toBe(true);
    await waitFor(() => expect(review()).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a failed Lichess import offers to paste the PGN, and can be tried again', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(apiError('Lichess game not found.', 404))
      .mockResolvedValueOnce(json({ pgn: '1. e4 e5 2. Nf3' }));
    vi.stubGlobal('fetch', fetchFn);
    render(<HomePage />);
    openLink('https://lichess.org/AbCdEfGh');
    expect(await screen.findByRole('alert')).toHaveTextContent('Lichess game not found.');
    expect(screen.getByRole('button', { name: 'Paste the PGN instead' })).toBeInTheDocument();
    expect(screen.queryByText(/Chess\.com link import/)).not.toBeInTheDocument();
    fireEvent.click(review());
    await waitFor(() => expect(push).toHaveBeenCalledWith('/review'));
  });

  it('a chess.com link has one main button, shows how far the search is, and stops on edit', async () => {
    const months = [
      { year: 2026, month: 10 },
      { year: 2026, month: 9 },
    ];
    let answer!: (r: Response) => void;
    const fetchFn = vi.fn((url: string) =>
      url.includes('archiveMonths')
        ? Promise.resolve(json({ months }))
        : new Promise<Response>((resolve) => (answer = resolve)),
    );
    vi.stubGlobal('fetch', fetchFn);
    render(<HomePage />);
    openLink('https://www.chess.com/game/live/123');
    type('Chess.com username', 'alice');
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Search archives' }));
    expect(await screen.findByText('Searching 2026-10… (1 of 2)')).toBeInTheDocument();

    type('Game link or username', 'https://www.chess.com/game/live/456');
    // The answer for the old link arrives late: it must not open a review.
    await act(async () => answer(json({ found: true, pgn: '1. e4 e5' })));
    expect(push).not.toHaveBeenCalled();
  });
});
