'use client';

import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { INPUT_CLASS } from '@/components/settings/controls';
import Button from '@/components/ui/Button';
import { useMessages } from '@/i18n/useMessages';
import { MAX_PGN_MB } from '@/lib/constants';
import { detectInput } from '@/parsers/links';
import { splitPgnGames } from '@/parsers/pgn';

export interface PgnInputProps {
  value: string;
  onChange: (v: string) => void;
  onFile: (text: string, name: string) => void;
  onSample: () => void;
  error?: string;
}

export default function PgnInput({ value, onChange, onFile, onSample, error }: PgnInputProps) {
  const { t } = useMessages();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const readFile = (file: File) => {
    if (file.size > MAX_PGN_MB * 1024 * 1024) {
      setFileError(t('input.pgnTooLarge', { size: MAX_PGN_MB }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFileError(null);
      onFile(typeof reader.result === 'string' ? reader.result : '', file.name);
    };
    reader.onerror = () => setFileError(t('input.couldNotReadFile', { name: file.name }));
    reader.readAsText(file);
  };

  const shownError = error ?? fileError ?? undefined;
  // Deferred, so that typing stays smooth in a file with thousands of games.
  const text = useDeferredValue(value);
  const found = useMemo(
    () => (detectInput(text.trim()).type === 'pgn' ? splitPgnGames(text).length : 0),
    [text],
  );

  return (
    <div>
      <label htmlFor="pgn-input" className="text-sm font-semibold text-ink">
        {t('input.pgnTextLabel')}
      </label>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) readFile(file);
        }}
        className={`mt-1.5 rounded-base transition-shadow ${dragging ? 'ring-2 ring-accent' : ''}`}
      >
        <textarea
          id="pgn-input"
          value={value}
          onChange={(e) => {
            setFileError(null);
            onChange(e.target.value);
          }}
          placeholder={t('input.pgnPlaceholder')}
          spellCheck={false}
          aria-describedby={shownError ? 'pgn-error pgn-hint' : 'pgn-hint'}
          aria-invalid={shownError ? true : undefined}
          className={`block min-h-36 resize-y font-mono text-[13px] leading-relaxed ${INPUT_CLASS}`}
        />
      </div>
      <p id="pgn-hint" role="status" className="mt-1.5 text-xs text-muted">
        {found > 0 && !shownError ? (
          <span className="font-semibold text-accent">{t('input.pgnFound', { count: found })}</span>
        ) : (
          t('input.pgnDragHint')
        )}
      </p>

      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>
          {t('input.uploadPgn')}
        </Button>
        <Button variant="secondary" onClick={onSample}>
          {t('input.loadSample')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".pgn,.txt,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) readFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {shownError && (
        <p
          id="pgn-error"
          role="alert"
          className="mt-3 rounded-base bg-dangerbg px-3 py-2 text-sm text-danger"
        >
          {shownError}
        </p>
      )}
    </div>
  );
}
