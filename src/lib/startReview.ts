// Hand-off between the input screen and the review screen.
export interface PendingReview {
  pgn?: string;
  fen?: string;
  reviewId?: string;
}

const KEY = 'chess-review:pending';

export function setPendingReview(p: PendingReview): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // sessionStorage unavailable; the review page will ask for input again.
  }
}

/** Stays until the next game replaces it, so a reload or a return finds the game again. */
export function openPendingReview(): (PendingReview & { reopened: boolean }) | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const { opened, ...pending } = JSON.parse(raw) as PendingReview & { opened?: true };
    if (!opened) sessionStorage.setItem(KEY, JSON.stringify({ ...pending, opened: true }));
    return { ...pending, reopened: !!opened };
  } catch {
    return null;
  }
}
