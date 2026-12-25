import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { getReview, listReviews, saveReview, deleteReview } from '@/engine/cache';
import { SAMPLE_PGN } from '@/lib/sampleGame';
import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';
import { buildReview } from './fixture';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(async () => {
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS } });
  for (const r of await listReviews()) await deleteReview(r.id);
});

describe('recent reviews', () => {
  it('says where reviews will appear while there are none', async () => {
    render(<HomePage />);
    expect(await screen.findByText(/^No reviews yet/)).toBeInTheDocument();
  });

  it('a deleted review can be brought back, complete', async () => {
    const review = buildReview(['e4', 'e5', 'Nf3']);
    review.headers = { ...review.headers, White: 'Anna', Black: 'Ben', Date: '1858.??.??' };
    await saveReview(review);
    render(<HomePage />);
    const open = await screen.findByRole('button', { name: /^Anna vs Ben/ });
    expect(open).toHaveTextContent('1858');
    expect(open).not.toHaveTextContent('?');

    fireEvent.click(button('Delete review Anna vs Ben'));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    expect(undo).toHaveFocus();
    expect(screen.getByText('Deleted: Anna vs Ben.')).toBeInTheDocument();
    await waitFor(async () => expect(await getReview(review.id)).toBeUndefined());

    fireEvent.click(undo);
    expect(await screen.findByRole('button', { name: /^Anna vs Ben/ })).toBeInTheDocument();
    expect(await getReview(review.id)).toEqual(review);
    expect(screen.queryByText(/^Deleted/)).toBeNull();
  });
});

describe('when the browser storage fails', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the offer to undo until the review is really back', async () => {
    const review = buildReview(['e4']);
    await saveReview(review);
    render(<HomePage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Delete review/ }));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    fireEvent.click(undo);
    expect(await screen.findByText(/could not change the saved data/)).toBeInTheDocument();
    put.mockRestore();
    fireEvent.click(button('Undo'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull());
    expect(await getReview(review.id)).toEqual(review);
  });

  it('does not say that there are no reviews when they cannot be read', async () => {
    vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(() => {
      throw new Error('damaged');
    });
    render(<HomePage />);
    expect(await screen.findByText(/could not be read/)).toBeInTheDocument();
    expect(screen.queryByText(/^No reviews yet/)).toBeNull();
  });
});

describe('the input card explains itself', () => {
  it('each tab says what its format is', () => {
    render(<HomePage />);
    expect(screen.getByText(/text record of a whole game/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'FEN' }));
    expect(screen.getByText(/describes a single position/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Link / Username' }));
    expect(screen.getByText(/choose from recent games/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Image' }));
    expect(screen.getByText(/Turn a picture of a board/)).toBeInTheDocument();
  });

  it('the text box confirms how many games it holds', async () => {
    render(<HomePage />);
    fireEvent.click(button('Load sample game'));
    expect(await screen.findByText(/^1 game found/)).toBeInTheDocument();
    const box = screen.getByLabelText('PGN text');
    fireEvent.change(box, { target: { value: `${SAMPLE_PGN}\n\n${SAMPLE_PGN}` } });
    expect(await screen.findByText(/^2 games found/)).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'hello' } });
    await waitFor(() => expect(screen.queryByText(/found/)).toBeNull());
  });

  it('the depth choice says what it costs and gives', () => {
    render(<HomePage />);
    const depth = screen.getByLabelText('Analysis depth');
    expect(depth).toHaveAccessibleDescription(/most games/);
    fireEvent.change(depth, { target: { value: 'quick' } });
    expect(depth).toHaveAccessibleDescription(/first look/);
  });
});
