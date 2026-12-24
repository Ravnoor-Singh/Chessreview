import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildReview } from './fixture';

const badge = vi.hoisted(() => vi.fn(() => null));
vi.mock('@/components/board/SquareBadge', () => ({ ClassBadge: badge }));

import MoveList from '@/components/moves/MoveList';

it('stepping redraws only the two moves whose highlight changes', () => {
  const review = buildReview(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6']);
  const plies = review.plies.map((p) => ({ ...p, classification: 'best' as const }));
  const props = { plies, onSelect: () => {}, filterClass: null, showEval: true };
  const { rerender } = render(<MoveList {...props} currentPly={3} />);
  expect(badge.mock.calls.length).toBeGreaterThanOrEqual(8);
  badge.mockClear();
  rerender(<MoveList {...props} currentPly={4} />);
  expect(badge.mock.calls.length).toBeLessThanOrEqual(2);
  expect(screen.getByRole('option', { selected: true }).textContent).toContain('Nc6');
});
