import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import EngineOptions from '@/components/settings/EngineOptions';
import { GameplaySection } from '@/components/settings/SectionsPanel';
import { DEFAULT_SETTINGS } from '@/store/settingsStore';

const pick = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('shows Auto for automatic threads and memory, and can go back to it', () => {
  const onChange = vi.fn();
  const { rerender } = render(<EngineOptions settings={DEFAULT_SETTINGS} onChange={onChange} />);
  expect(screen.getByLabelText(/^Engine threads/)).toHaveDisplayValue('Auto');
  expect(screen.getByLabelText(/^Engine hash/)).toHaveDisplayValue('Auto');
  pick(/^Engine hash/, '256');
  expect(onChange).toHaveBeenLastCalledWith({ hashMb: 256 });

  // A value saved by the old free-number field is still shown.
  rerender(<EngineOptions settings={{ ...DEFAULT_SETTINGS, hashMb: 48 }} onChange={onChange} />);
  expect(screen.getByLabelText(/^Engine hash/)).toHaveDisplayValue('48');
  pick(/^Engine hash/, '0');
  expect(onChange).toHaveBeenLastCalledWith({ hashMb: 0 });
});

it('keeps the advanced options folded, on the settings page too', () => {
  render(<GameplaySection draft={DEFAULT_SETTINGS} patch={() => {}} hover={() => {}} />);
  const folded = screen.getByText('Advanced engine options').closest('details')!;
  expect(folded.open).toBe(false);
  expect(folded).toContainElement(screen.getByLabelText('Engine build'));
  expect(folded).not.toContainElement(screen.getByLabelText('Analysis depth'));
});
