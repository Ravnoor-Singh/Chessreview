import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import BoardEditor from '@/components/input/BoardEditor';

const open = (initialFen: string) => {
  const onDone = vi.fn();
  render(<BoardEditor initialFen={initialFen} onDone={onDone} onCancel={vi.fn()} />);
  return { onDone, done: () => screen.getByRole('button', { name: 'Done' }) };
};

it('keeps en passant and the counters of a position that was not changed', () => {
  const fen = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
  const { onDone, done } = open(fen);
  fireEvent.click(done());
  expect(onDone).toHaveBeenLastCalledWith(fen);
  fireEvent.contextMenu(screen.getByRole('gridcell', { name: /^a2/ }));
  fireEvent.click(done());
  expect(onDone).toHaveBeenLastCalledWith(
    'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/1PPP1PPP/RNBQKBNR w KQkq - 0 1',
  );
});

it('does not hand over a position that would crash the engine', () => {
  const { done } = open('4k3/4R3/8/8/8/8/8/4K3 w - - 0 1');
  expect(screen.getByRole('alert')).toHaveTextContent(/in check/);
  expect(done()).toBeDisabled();
});
