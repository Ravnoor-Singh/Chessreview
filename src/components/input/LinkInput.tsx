'use client';

import { INPUT_CLASS } from '@/components/settings/controls';
import Button from '@/components/ui/Button';
import { useMessages } from '@/i18n/useMessages';

export interface LinkInputProps {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  /** When true, show the offline state: link import needs the network (Prompt 9). */
  offline?: boolean;
  /**
   * Show the graceful fallback panel (Prompt 11): instructions for
   * exporting the PGN by hand from chess.com (true) or Lichess, plus a
   * one-click switch to the PGN tab.
   */
  showFallback?: boolean | 'lichess';
  /** One-click switch to the PGN tab (the "paste the PGN instead" path). */
  onSwitchToPgn?: () => void;
}

export const OFFLINE_LINK_MESSAGE =
  "You're offline — link import needs internet; paste a PGN or use the editor instead";

const DEFAULT_HINT =
  'Accepted: a chess.com game link (chess.com/game/live/… or /game/daily/…), a Lichess game link (lichess.org/…), or just a Chess.com / Lichess username to browse recent games.';

export default function LinkInput({
  value,
  onChange,
  error,
  hint,
  offline,
  showFallback,
  onSwitchToPgn,
}: LinkInputProps) {
  const { t } = useMessages();
  const localizedHint =
    hint === undefined || hint === DEFAULT_HINT ? t('input.linkHintLong') : hint;
  return (
    <div>
      {offline && (
        <p
          role="note"
          className="mb-3 rounded-base bg-warnbg px-3 py-2 text-sm font-medium text-warn"
        >
          {t('input.offlineLink')}
        </p>
      )}
      <label htmlFor="link-input" className="text-sm font-semibold text-ink">
        {t('input.linkLabel')}
      </label>
      <input
        id="link-input"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('input.linkPlaceholder')}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'link-error link-hint' : 'link-hint'}
        className={`mt-1.5 text-sm ${INPUT_CLASS}`}
      />
      <p id="link-hint" className="mt-1.5 text-xs leading-relaxed text-muted">
        {localizedHint}
      </p>
      {error && (
        <p
          id="link-error"
          role="alert"
          className="mt-2 rounded-base bg-dangerbg px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {showFallback && (
        <div
          data-testid="chesscom-fallback-panel"
          className="mt-3 rounded-base border border-line bg-panel2 px-3 py-3"
        >
          <p className="text-sm font-semibold text-ink">
            {t(
              showFallback === 'lichess'
                ? 'input.lichessFallbackTitle'
                : 'input.chesscomFallbackTitle',
            )}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {t(
              showFallback === 'lichess'
                ? 'input.lichessFallbackBody'
                : 'input.chesscomFallbackBody',
            )}
          </p>
          <Button className="mt-3" onClick={onSwitchToPgn}>
            {t('input.switchToPgn')}
          </Button>
        </div>
      )}
    </div>
  );
}
