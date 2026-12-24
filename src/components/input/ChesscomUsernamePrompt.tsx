'use client';

import { INPUT_CLASS } from '@/components/settings/controls';
import Button from '@/components/ui/Button';
import { useMessages } from '@/i18n/useMessages';

export interface ChesscomUsernamePromptProps {
  /** Current username value (pre-filled from the last successful import). */
  username: string;
  onUsernameChange: (v: string) => void;
  /** Start the archive search with the entered username. */
  onSearch: () => void;
  /** True while the month-by-month archive search is running. */
  searching?: boolean;
  /** Progress line, e.g. "Searching 2026-10…" (already localized). */
  progress?: string;
  /** Cancel the running search. */
  onCancel?: () => void;
}

/**
 * Inline (NOT modal) username prompt for chess.com link imports
 * (Round 2, Prompt 2). A game link alone cannot be resolved through the
 * official public API — the API is organized by player — so the link tab
 * asks, right under the link field, for one player's username and then
 * searches that player's monthly archives for the game.
 */
export default function ChesscomUsernamePrompt({
  username,
  onUsernameChange,
  onSearch,
  searching,
  progress,
  onCancel,
}: ChesscomUsernamePromptProps) {
  const { t } = useMessages();
  return (
    <form
      data-testid="chesscom-username-prompt"
      className="mt-3 rounded-base border border-line bg-panel2 px-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!searching && username.trim()) onSearch();
      }}
    >
      <p className="text-sm font-semibold text-ink">{t('input.chesscomUsernameTitle')}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted">{t('input.chesscomUsernameBody')}</p>
      <label htmlFor="chesscom-username" className="mt-3 block text-sm font-semibold text-ink">
        {t('input.chesscomUsernameLabel')}
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          id="chesscom-username"
          type="text"
          autoFocus
          value={username}
          onChange={(e) => onUsernameChange(e.target.value)}
          placeholder={t('input.chesscomUsernamePlaceholder')}
          spellCheck={false}
          autoComplete="off"
          disabled={searching}
          className={`text-sm ${INPUT_CLASS}`}
        />
        <Button type="submit" disabled={searching || !username.trim()}>
          {t('input.searchArchives')}
        </Button>
        {searching && onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
      {searching && progress && (
        <p role="status" className="mt-2 text-sm text-muted">
          {progress}
        </p>
      )}
    </form>
  );
}
