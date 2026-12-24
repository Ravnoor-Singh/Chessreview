import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ErrorPage from '@/app/error';
import NotFound from '@/app/not-found';
import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';

beforeEach(() => useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS } }));

it('an unknown address leads back home, in the chosen language', () => {
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'es' } });
  render(<NotFound />);
  expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('does not exist');
  expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/');
});

it('a crash offers another try, and does not show the technical message', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const reset = vi.fn();
  render(<ErrorPage error={new Error('secret detail')} reset={reset} />);
  expect(document.body).not.toHaveTextContent('secret detail');
  // What a person can copy names the crash, by its kind only.
  expect(screen.getByLabelText('Technical details')).toHaveTextContent('page/crash Error');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(reset).toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
});
