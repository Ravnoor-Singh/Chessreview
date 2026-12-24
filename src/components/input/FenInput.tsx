'use client';

import { INPUT_CLASS } from '@/components/settings/controls';
import Button from '@/components/ui/Button';
import { useMessages } from '@/i18n/useMessages';
import { validateFen } from '@/parsers/fen';

export interface FenInputProps {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  onOpenEditor: () => void;
}

export default function FenInput({ value, onChange, error, onOpenEditor }: FenInputProps) {
  const { t } = useMessages();
  const valid = !error && validateFen(value).valid;
  return (
    <div>
      <label htmlFor="fen-input" className="text-sm font-semibold text-ink">
        {t('input.fenLabel')}
      </label>
      <input
        id="fen-input"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby="fen-feedback"
        className={`mt-1.5 font-mono text-[13px] ${INPUT_CLASS}`}
      />
      <div id="fen-feedback" className="mt-1.5 min-h-[1.25rem] text-xs" aria-live="polite">
        {error ? (
          <span role="alert" className="text-danger">
            {error}
          </span>
        ) : valid ? (
          <span className="text-accent">{t('input.fenValid')}</span>
        ) : (
          <span className="text-muted">{t('input.fenHint')}</span>
        )}
      </div>
      <Button variant="secondary" className="mt-2" onClick={onOpenEditor}>
        {t('input.openBoardEditor')}
      </Button>
    </div>
  );
}
