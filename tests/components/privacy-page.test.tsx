import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PrivacyPage from '@/components/settings/PrivacyPage';
import { ensureDictionary, LOCALES } from '@/i18n';
import { PRIVACY } from '@/i18n/privacy';
import { deleteEverything } from '@/lib/storage';
import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';

vi.mock('@/lib/storage', () => ({ deleteEverything: vi.fn() }));

beforeEach(() => useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS } }));
afterEach(() => Reflect.deleteProperty(navigator, 'globalPrivacyControl'));

it('turns error reports off', () => {
  render(<PrivacyPage />);
  const toggle = screen.getByRole('switch', { name: 'Send error reports' });
  expect(toggle).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(toggle);
  expect(useSettingsStore.getState().settings.errorReports).toBe(false);
});

it('says so when the browser already refuses tracking', () => {
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
  render(<PrivacyPage />);
  expect(screen.getByText(PRIVACY.en.reports.blocked)).toBeInTheDocument();
  expect(screen.queryByRole('switch')).toBeNull();
});

it('deletes everything only on the second click, and admits a failure', async () => {
  vi.mocked(deleteEverything).mockRejectedValue(new Error('blocked'));
  render(<PrivacyPage />);
  fireEvent.click(screen.getByRole('button', { name: PRIVACY.en.remove.button }));
  expect(deleteEverything).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: PRIVACY.en.remove.confirm }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Not everything'));
});

it('shows the details before anyone can post them', () => {
  render(<PrivacyPage />);
  const details = screen.getByLabelText('Technical details');
  expect(details).toHaveTextContent('App version: local');
  const link = screen.getByRole('link', { name: 'Report on GitHub' });
  // The address must not carry anything: the person decides what to paste.
  expect(link.getAttribute('href')).toMatch(/issues\/new\?template=bug\.yml$/);
});

it.each(LOCALES)('is complete in %s', async (locale) => {
  await ensureDictionary(locale);
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, locale } });
  render(<PrivacyPage />);
  expect(within(screen.getByRole('main')).getByRole('heading', { level: 1 })).toHaveTextContent(
    PRIVACY[locale].title,
  );
  for (const part of ['device', 'server'] as const) {
    expect(PRIVACY[locale][part].items).toHaveLength(PRIVACY.en[part].items.length);
  }
});
