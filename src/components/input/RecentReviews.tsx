'use client';

import { useCallback, useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/Icon';
import {
  deleteReview,
  getReview,
  listReviews,
  saveReview,
  type ReviewSummary,
} from '@/engine/cache';
import { useMessages } from '@/i18n/useMessages';
import type { GameReview } from '@/lib/types';

/** Reviews saved on this device. A deleted one can be brought back until the next deletion. */
export default function RecentReviews({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useMessages();
  const [reviews, setReviews] = useState<ReviewSummary[] | null>(null);
  const [deleted, setDeleted] = useState<GameReview | null>(null);

  const refresh = useCallback(async () => setReviews(await listReviews()), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const remove = async (id: string) => {
    // Without a copy there is nothing to undo with, so keep the entry.
    const copy = await getReview(id);
    if (!copy) return;
    await deleteReview(id);
    setDeleted(copy);
    await refresh();
  };
  const undo = async () => {
    if (!deleted) return;
    await saveReview(deleted);
    setDeleted(null);
    await refresh();
  };

  if (!reviews) return null;
  return (
    <section
      id="recent"
      className="mt-6 scroll-mt-4 rounded-base bg-panel p-4 shadow-lg sm:px-5"
      aria-label={t('input.recentReviewsLabel')}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-base font-bold">{t('input.recentReviews')}</h2>
        {reviews.length > 0 && <p className="text-xs text-muted">{t('input.recentReviewsNote')}</p>}
      </div>
      {deleted && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-base bg-panel2 px-3 py-1.5 text-sm">
          <p role="status">
            {t('input.reviewDeleted', {
              white: deleted.headers.White ?? t('common.white'),
              black: deleted.headers.Black ?? t('common.black'),
            })}
          </p>
          {/* The pressed delete button is gone, so the focus moves here. */}
          <Button
            key={deleted.id}
            variant="secondary"
            size="sm"
            autoFocus
            onClick={() => void undo()}
          >
            {t('common.undo')}
          </Button>
        </div>
      )}
      {reviews.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t('input.noRecentReviews')}</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="flex items-center gap-1 py-1">
              <button
                type="button"
                className="min-h-11 min-w-0 flex-1 rounded px-2 py-1 text-left text-sm hover:bg-hover"
                onClick={() => onOpen(r.id)}
              >
                <span className="block break-words font-semibold">
                  {r.white} {t('common.vs')} {r.black}
                </span>
                <span className="block text-xs text-muted">
                  {/* PGN writes unknown parts of a date as "??". */}
                  {[r.result, r.date.replace(/[.?]+$/, '')].filter(Boolean).join(' · ')}
                </span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('input.deleteReview', { white: r.white, black: r.black })}
                onClick={() => void remove(r.id)}
              >
                <Icon name="delete" className="h-5 w-5 text-muted" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
