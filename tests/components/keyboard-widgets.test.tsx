// Every composite control is one Tab stop with the keys its role promises.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useKeyboard } from '@/hooks/useKeyboard';
import Board from '@/components/board/Board';
import { ClassBadge } from '@/components/board/SquareBadge';
import EvalGraph from '@/components/eval/EvalGraph';
import BoardEditor from '@/components/input/BoardEditor';
import MoveList from '@/components/moves/MoveList';
import EplChart from '@/components/review/EplChart';
import { Row, Segmented, Toggle } from '@/components/settings/controls';
import { CLASS_STYLE } from '@/lib/constants';
import { buildPlies } from './fixture';
import type { MoveClass, PlyAnalysis } from '@/lib/types';

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    disconnect() {}
  },
);

const SANS = ['', 'e4', 'e5', 'Nf3', 'Nc6'];
const PLIES = SANS.map((san, ply) => ({
  ply,
  san: san || undefined,
  color: ply === 0 ? undefined : ply % 2 ? 'w' : 'b',
  fen: buildPlies(SANS.slice(1))[ply].fen,
  evalWhiteCp: 30,
  winProbWhite: 52,
  epl: ply === 4 ? 1.5 : 0,
  classification: ply === 4 ? 'mistake' : ply ? 'best' : undefined,
  lines: [],
})) as unknown as PlyAnalysis[];

const stops = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>('button, [tabindex]')].filter((el) => el.tabIndex >= 0);
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });

describe('segmented choice', () => {
  function Demo() {
    const [value, setValue] = useState('b');
    const options = ['a', 'b', 'c'].map((v) => ({ value: v, label: v }));
    return <Segmented label="Letter" value={value} options={options} onChange={setValue} />;
  }
  it('is one Tab stop, and arrows choose', () => {
    render(<Demo />);
    const group = screen.getByRole('radiogroup');
    expect(stops(group)).toEqual([screen.getByRole('radio', { name: 'b' })]);
    stops(group)[0].focus();
    press('ArrowRight');
    expect(screen.getByRole('radio', { name: 'c' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'c' })).toBeChecked();
    press('ArrowDown');
    expect(screen.getByRole('radio', { name: 'a' })).toBeChecked();
    press('ArrowUp');
    expect(screen.getByRole('radio', { name: 'c' })).toBeChecked();
  });
});

it('a setting is described by its hint', () => {
  render(
    <>
      <Row label="Arrows" hint="Shows the best move.">
        <Toggle checked label="Arrows" onChange={vi.fn()} />
      </Row>
      <Row label="Depth" hint="Slower is better.">
        <select aria-label="Depth" />
      </Row>
    </>,
  );
  expect(screen.getByRole('switch')).toHaveAccessibleDescription('Shows the best move.');
  expect(screen.getByRole('combobox')).toHaveAccessibleDescription('Slower is better.');
});

describe('board editor', () => {
  it('is a grid of rows with one Tab stop, moved by the arrow keys', () => {
    render(
      <BoardEditor
        initialFen="4k3/8/8/8/8/8/8/4K3 w - - 0 1"
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const grid = screen.getByRole('grid');
    expect(within(grid).getAllByRole('row')).toHaveLength(8);
    expect(stops(grid)).toHaveLength(1);
    stops(grid)[0].focus();
    const at = () => document.activeElement!.getAttribute('data-square');
    expect(at()).toBe('a8');
    press('ArrowUp');
    expect(at()).toBe('a8');
    press('ArrowDown');
    press('ArrowRight');
    expect(at()).toBe('b7');
    press('End');
    expect(at()).toBe('h1');
    expect(stops(grid)).toEqual([document.activeElement]);
  });

  it('says the names of pieces, not their codes', () => {
    render(
      <BoardEditor
        initialFen="4k3/8/8/8/8/8/8/4K3 w - - 0 1"
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole('gridcell', { name: 'e8, black king' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /white knight/i })).toBeInTheDocument();
  });
});

it('the loss chart is one Tab stop, and arrows walk over its bars', () => {
  const onJump = vi.fn();
  render(<EplChart plies={PLIES} currentPly={0} onJump={onJump} />);
  const bars = screen.getAllByRole('button');
  expect(stops(screen.getByRole('group'))).toEqual([bars[0]]);
  bars[0].focus();
  press('End');
  expect(bars[3]).toHaveFocus();
  press('ArrowLeft');
  expect(bars[2]).toHaveFocus();
  expect(onJump).not.toHaveBeenCalled();
});

it('the evaluation graph is a slider that takes the focus and says what it shows', () => {
  const onSeek = vi.fn();
  const graph = (ply: number) => <EvalGraph plies={PLIES} currentPly={ply} onSeek={onSeek} />;
  const { rerender } = render(graph(4));
  const slider = screen.getByRole('slider');
  expect(slider).toHaveAttribute('tabindex', '0');
  expect(slider).toHaveAttribute('aria-valuetext', '2… Nc6, +0.3, Mistake');
  fireEvent.keyDown(slider, { key: 'ArrowDown' });
  expect(onSeek).toHaveBeenLastCalledWith(3);
  rerender(graph(1));
  fireEvent.keyDown(slider, { key: 'ArrowUp' });
  expect(onSeek).toHaveBeenLastCalledWith(2);
});

it('the move list is one Tab stop that points at the current move', () => {
  const onSelect = vi.fn();
  const list = (currentPly: number) => (
    <MoveList
      plies={PLIES}
      currentPly={currentPly}
      onSelect={onSelect}
      filterClass={null}
      showEval
    />
  );
  const { rerender } = render(list(2));
  const box = screen.getByRole('listbox');
  expect(box).toHaveAttribute('tabindex', '0');
  expect(stops(box)).toHaveLength(0);
  const active = () => document.getElementById(box.getAttribute('aria-activedescendant') ?? '');
  expect(active()).toHaveTextContent('e5');
  fireEvent.keyDown(box, { key: 'ArrowDown' });
  expect(onSelect).toHaveBeenLastCalledWith(3);
  fireEvent.keyDown(box, { key: 'ArrowUp' });
  expect(onSelect).toHaveBeenLastCalledWith(1);
  rerender(list(0));
  expect(box).not.toHaveAttribute('aria-activedescendant');
});

it('choosing a promotion piece works from the keyboard and gives the focus back', () => {
  const onUserMove = vi.fn();
  render(
    <Board
      fen="8/P6k/8/8/8/8/7K/8 w - - 0 1"
      orientation="w"
      interactive
      onUserMove={onUserMove}
      animationMs={0}
    />,
  );
  const board = screen.getByRole('grid');
  board.focus();
  for (let i = 0; i < 4; i++) press('ArrowLeft');
  for (let i = 0; i < 5; i++) press('ArrowUp');
  press('Enter');
  press('ArrowUp');
  press('Enter');
  expect(screen.queryByText(/played$/)).toBeNull(); // nothing is chosen yet
  expect(screen.getByRole('dialog')).toHaveFocus();
  press('Escape');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(board).toHaveFocus();
  press('Enter');
  const dialog = screen.getByRole('dialog');
  expect(stops(dialog).map((el) => el.getAttribute('aria-label'))).toEqual([
    expect.stringMatching(/queen/i),
    expect.stringMatching(/rook/i),
    expect.stringMatching(/bishop/i),
    expect.stringMatching(/knight/i),
  ]);
  fireEvent.click(stops(dialog)[3]);
  expect(onUserMove).toHaveBeenCalledWith('a7a8n');
});

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
it.each(Object.keys(CLASS_STYLE) as MoveClass[])('the %s symbol stands out', (cls) => {
  const { container } = render(<ClassBadge classification={cls} size={16} />);
  const symbol = container.querySelector('text, polygon, path')!;
  const ink = symbol.closest('[fill^="#"]')?.getAttribute('fill') ?? symbol.getAttribute('stroke')!;
  const [hi, lo] = [luminance(ink), luminance(CLASS_STYLE[cls].color)].sort((a, b) => b - a);
  expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(3);
});

it('an import error is part of the description of its field', async () => {
  const { default: PgnInput } = await import('@/components/input/PgnInput');
  const { default: LinkInput } = await import('@/components/input/LinkInput');
  const noop = () => {};
  render(
    <>
      <PgnInput value="x" onChange={noop} onFile={noop} onSample={noop} error="Bad game" />
      <LinkInput value="x" onChange={noop} error="Bad link" />
    </>,
  );
  expect(screen.getByLabelText(/PGN/)).toHaveAccessibleDescription(/Bad game/);
  expect(screen.getByLabelText('Game link or username')).toHaveAccessibleDescription(/Bad link/);
});

it('says once, not twice, that something happened', async () => {
  const { default: ToastViewport } = await import('@/components/ui/Toast');
  const { container } = render(<ToastViewport toasts={[{ id: 1, message: 'Copied' }]} />);
  expect(screen.getByText('Copied')).toBeInTheDocument();
  expect(container.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(
    1,
  );
});

it('the squares say what the colours show: check, the chosen piece and its moves', () => {
  render(
    <Board
      fen="4k3/8/8/8/8/8/4r3/4K2R w - - 0 1"
      orientation="w"
      interactive
      onUserMove={() => true}
      animationMs={0}
    />,
  );
  expect(screen.getByRole('gridcell', { name: 'e1, white king, in check' })).toBeTruthy();
  const board = screen.getByRole('grid', { name: /chess board/i });
  expect(board).toHaveAttribute('tabindex', '0');
  board.focus();
  press('ArrowDown');
  press('Enter');
  expect(screen.getByRole('gridcell', { name: /^e1, .*selected/ })).toBeTruthy();
  expect(screen.getByRole('gridcell', { name: 'f1, legal move' })).toBeTruthy();
  expect(screen.getByRole('gridcell', { name: 'e2, black rook, legal move' })).toBeTruthy();
});

it('a finger that starts on a piece moves the piece, not the game', () => {
  const swipe = vi.fn();
  render(
    <div onTouchEnd={swipe}>
      <Board
        fen="4k3/8/8/8/8/8/8/4K2R w - - 0 1"
        orientation="w"
        interactive
        onUserMove={() => true}
        animationMs={0}
      />
    </div>,
  );
  const grid = screen.getByRole('grid');
  grid.parentElement!.getBoundingClientRect = () => new DOMRect(0, 0, 800, 800);
  const touch = (clientX: number, clientY: number) => {
    fireEvent(grid, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX, clientY }));
    fireEvent.touchEnd(grid, { changedTouches: [{ clientX: clientX - 200, clientY }] });
  };
  touch(750, 750); // the rook
  expect(swipe).not.toHaveBeenCalled();
  touch(350, 350); // an empty square
  expect(swipe).toHaveBeenCalledTimes(1);
});

describe('page shortcuts', () => {
  const Page = ({ f, on }: { f: () => void; on?: boolean }) => {
    useKeyboard({ f, Escape: f }, on);
    return null;
  };

  it.each(['ctrlKey', 'metaKey', 'altKey'])('leave %s combinations to the browser', (modifier) => {
    const f = vi.fn();
    render(<Page f={f} />);
    expect(fireEvent.keyDown(document.body, { key: 'f', [modifier]: true })).toBe(true);
    expect(f).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'f' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('can be turned off, except Escape', () => {
    const f = vi.fn();
    render(<Page f={f} on={false} />);
    fireEvent.keyDown(document.body, { key: 'f' });
    expect(f).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
