import { Chess } from 'chess.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MoveList from '@/components/moves/MoveList';
import { buildPlies } from './fixture';

const LINE = ['e4', 'e5', 'Nf3', 'Nc6'];

describe('MoveList time labels', () => {
  it('shows time spent per move when clocks exist', () => {
    const plies = buildPlies(LINE, [
      { timeSpentMs: 12_000, clockMs: 588_000 },
      { timeSpentMs: 3_400, clockMs: 596_600 },
      { timeSpentMs: 83_000, clockMs: 505_000 },
      { timeSpentMs: 1_000, clockMs: 595_600 },
    ]);
    render(
      <MoveList
        plies={plies}
        currentPly={0}
        onSelect={() => {}}
        filterClass={null}
        showEval
        baseTimeMs={600_000}
      />,
    );
    expect(screen.getByText('12s')).toBeInTheDocument();
    expect(screen.getByText('3.4s')).toBeInTheDocument();
    expect(screen.getByText('1:23')).toBeInTheDocument();
  });

  it('shows no time labels and no layout placeholders when there are no clocks', () => {
    const plies = buildPlies(LINE, [{}, {}, {}, {}]);
    render(
      <MoveList plies={plies} currentPly={0} onSelect={() => {}} filterClass={null} showEval />,
    );
    expect(screen.queryByText(/^\d+(\.\d)?s$/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Time trouble')).not.toBeInTheDocument();
  });

  it('marks time-trouble moves with an accessible clock glyph', () => {
    const plies = buildPlies(LINE, [
      { timeSpentMs: 5_000, clockMs: 595_000 },
      { timeSpentMs: 5_000, clockMs: 15_000 }, // Black under 30 s after 1...e5
      { timeSpentMs: 5_000, clockMs: 590_000 },
      { timeSpentMs: 5_000, clockMs: 580_000 },
    ]);
    render(
      <MoveList
        plies={plies}
        currentPly={0}
        onSelect={() => {}}
        filterClass={null}
        showEval
        baseTimeMs={600_000}
      />,
    );
    expect(screen.getAllByLabelText('Time trouble')).toHaveLength(1);
  });
});

it('a game that Black starts keeps its move numbers and columns', () => {
  const chess = new Chess('4k3/8/8/8/8/8/4P3/4K3 b - - 0 7');
  const start = { ply: 0, fen: chess.fen(), evalWhiteCp: 0, lines: [], depth: 0, winProbWhite: 50 };
  const plies = [
    start,
    ...['Kd7', 'e4', 'Kd6'].map((san, i) => {
      const { color } = chess.move(san);
      return { ...start, ply: i + 1, fen: chess.fen(), san, color };
    }),
  ];
  const { container } = render(
    <MoveList
      plies={plies}
      currentPly={1}
      onSelect={() => {}}
      filterClass={null}
      showEval={false}
    />,
  );
  const rows = [...container.querySelectorAll('li')].map((row) => row.textContent);
  expect(rows).toEqual(['7.Kd7', '8.e4Kd6']);
  expect(container.querySelector('li')!.children[1]).toHaveTextContent('');
});
