import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import MoveList from '@/components/moves/MoveList';
import { buildPlies } from './fixture';

afterEach(() => vi.unstubAllGlobals());

// Long games place their rows by arithmetic, so the row height has to match
// the 44px that every button gets on a touch screen.
it.each([
  [true, '44px'],
  [false, '36px'],
])('rows of a long game, touch screen: %s', (matches, height) => {
  vi.stubGlobal('matchMedia', () => ({ matches }));
  const sans = Array.from({ length: 200 }, (_, i) => ['Nf3', 'Nf6', 'Ng1', 'Ng8'][i % 4]);
  const plies = buildPlies(
    sans,
    sans.map(() => ({})),
  );
  const { container } = render(
    <MoveList plies={plies} currentPly={0} onSelect={() => {}} filterClass={null} showEval />,
  );
  expect(container.querySelector('li')).toHaveStyle({ height });
});
