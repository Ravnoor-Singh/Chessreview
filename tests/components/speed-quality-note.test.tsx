import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { GameplaySection } from '@/components/settings/SectionsPanel';
import { DEFAULT_SETTINGS } from '@/store/settingsStore';

it('explains what a deeper analysis costs and gives, next to the depth choice', () => {
  render(<GameplaySection draft={DEFAULT_SETTINGS} patch={() => {}} hover={() => {}} />);
  expect(screen.getByText(/Quick gives the fastest review/)).toBeTruthy();
});
