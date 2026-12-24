'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import BoardEditor from '@/components/input/BoardEditor';
import { reportProblem } from '@/lib/problems';
import { IMAGE_TYPES, recognizeScreenshot, VisionWorkerError } from '@/vision/client';
import {
  assembleFen,
  fenToSquares,
  flipSquares,
  squareName,
  validatePosition,
  type Turn,
} from '@/vision/validate';
import type { PieceKey } from '@/vision/types';
import { useMessages } from '@/i18n/useMessages';
import type { MessageKey } from '@/i18n';

export interface ImageInputProps {
  onOpenEditor: () => void;
  /** Route a confirmed FEN into analysis (the page's review flow). */
  onAnalyzeFen?: (fen: string) => void;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'working'; stage: string }
  | {
      kind: 'review';
      confidences: number[];
      meanConfidence: number;
      totalMs: number;
      flipped: boolean;
    }
  | { kind: 'failed'; totalMs: number }
  | { kind: 'error'; message: string };

const STAGE_LABELS: Record<string, MessageKey> = {
  'loading-pieces': 'vision.stageLoadingPieces',
  detecting: 'vision.stageDetecting',
  recognizing: 'vision.stageRecognizing',
};

/** Nobody has said whose move it is; the editor drops impossible rights. */
const ASSUMED = '? KQkq - 0 1';
const EMPTY_FEN = `8/8/8/8/8/8/8/8 ${ASSUMED}`;

export default function ImageInput({ onOpenEditor, onAnalyzeFen }: ImageInputProps) {
  const { t, locale, formatDecimal1, formatPercentFraction } = useMessages();
  const fileRef = useRef<HTMLInputElement | null>(null);
  /** The running recognition: only the latest one may update the page. */
  const runRef = useRef<AbortController | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [editorFen, setEditorFen] = useState<string>(EMPTY_FEN);
  /** What the editor shows now, with the user's changes. */
  const [currentFen, setCurrentFen] = useState<string>(EMPTY_FEN);
  const [editorKey, setEditorKey] = useState(0);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  useEffect(() => () => runRef.current?.abort(), []);

  const showInEditor = (fen: string) => {
    setEditorFen(fen);
    setCurrentFen(fen);
    setEditorKey((k) => k + 1);
  };

  const analyze = (fen: string) => {
    if (onAnalyzeFen) onAnalyzeFen(fen);
    else onOpenEditor();
  };

  const handleFile = async (file: File) => {
    runRef.current?.abort();
    runRef.current = new AbortController();
    const { signal } = runRef.current;
    setPreviewUrl(URL.createObjectURL(file));
    setFileName(file.name);
    setPhase({ kind: 'working', stage: 'checking' });
    try {
      const { outcome, totalMs } = await recognizeScreenshot(file, {
        locale,
        signal,
        onProgress: (stage) => {
          if (!signal.aborted) setPhase({ kind: 'working', stage });
        },
      });
      if (signal.aborted) return;
      if (outcome.status === 'not-found') {
        reportProblem('vision/not-found');
        setPhase({ kind: 'failed', totalMs });
        showInEditor(EMPTY_FEN);
        return;
      }
      const squares = outcome.result.squares.map((s) => s.piece) as (PieceKey | null)[];
      showInEditor(assembleFen(squares, '?', 'KQkq'));
      setPhase({
        kind: 'review',
        confidences: outcome.result.squares.map((s) => s.confidence),
        meanConfidence: outcome.result.meanConfidence,
        totalMs,
        flipped: false,
      });
    } catch (err) {
      if (signal.aborted) return;
      if (err instanceof VisionWorkerError) reportProblem('vision/worker', err);
      setPhase({
        kind: 'error',
        message: err instanceof Error ? err.message : t('vision.recognitionFailedUnexpected'),
      });
    }
  };

  const reset = () => {
    runRef.current?.abort();
    setPhase({ kind: 'idle' });
    setPreviewUrl(null);
    setFileName(null);
  };

  // The swap button rotates the board 180°, and the highlights with it.
  const review = phase.kind === 'review' ? phase : null;
  const highlights = useMemo<Record<string, 'low' | 'uncertain'>>(() => {
    if (!review) return {};
    const out: Record<string, 'low' | 'uncertain'> = {};
    for (let i = 0; i < 64; i++) {
      const conf = review.flipped ? review.confidences[63 - i] : review.confidences[i];
      if (conf < 0.6) out[squareName(i)] = 'low';
      else if (conf < 0.8) out[squareName(i)] = 'uncertain';
    }
    return out;
  }, [review]);
  const warnings = useMemo(
    () => validatePosition(fenToSquares(currentFen), '?', locale).warnings,
    [currentFen, locale],
  );

  const swapOrientation = () => {
    if (!review) return;
    // Rotate the editor's CURRENT position (including any fixes the user
    // already made). The kings and rooks now stand somewhere else, so the
    // castling rights are assumed afresh.
    const turn = currentFen.split(' ')[1] as Turn;
    showInEditor(assembleFen(flipSquares(fenToSquares(currentFen)), turn, 'KQkq'));
    setPhase({ ...review, flipped: !review.flipped });
  };

  const showEditor = phase.kind === 'review' || phase.kind === 'failed';
  // Showing the picture decodes it, so it has to pass the checks first.
  const checked =
    phase.kind !== 'error' && !(phase.kind === 'working' && phase.stage === 'checking');

  return (
    <div>
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-bold text-ink">{t('vision.importTitle')}</h2>
        <span className="rounded-full border border-line bg-panel2 px-2 py-0.5 text-xs font-semibold text-muted">
          {t('vision.betaLabel')}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {t('vision.importIntro')} <strong className="text-ink">{t('vision.neverLeave')}</strong>
        {t('vision.importIntroTail')}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant={phase.kind === 'idle' || phase.kind === 'error' ? 'primary' : 'secondary'}
          onClick={() => fileRef.current?.click()}
        >
          {t('vision.chooseScreenshot')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_TYPES}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />
        {phase.kind !== 'idle' && (
          <Button variant="secondary" onClick={reset}>
            {t(phase.kind === 'working' ? 'common.cancel' : 'vision.startOver')}
          </Button>
        )}
      </div>

      {phase.kind === 'working' && (
        <p role="status" className="mt-3 text-sm text-muted">
          {STAGE_LABELS[phase.stage] ? t(STAGE_LABELS[phase.stage]) : t('vision.working')}
        </p>
      )}

      {phase.kind === 'error' && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {t('vision.recognitionFailedPrefix')} {phase.message}{' '}
          {t('vision.recognitionFailedSuffix')}
        </p>
      )}

      {phase.kind === 'failed' && (
        <div
          role="alert"
          className="mt-3 rounded border border-line bg-warnbg p-3 text-sm text-ink"
        >
          <strong>{t('vision.noBoardTitle')}</strong> {t('vision.noBoardBody')}{' '}
          {t('vision.recognitionTook', { seconds: formatDecimal1(phase.totalMs / 1000) })}
        </div>
      )}

      {review && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-ink">
            {t('vision.confidenceLabel')}{' '}
            <strong>{formatPercentFraction(review.meanConfidence)}</strong>{' '}
            <span className="text-muted">
              {t('vision.confidenceMeta', {
                seconds: formatDecimal1(review.totalMs / 1000),
                side: t(review.flipped ? 'common.black' : 'common.white'),
              })}
            </span>
          </p>
          {review.meanConfidence < 0.9 && (
            <p role="alert" className="rounded border border-line bg-warnbg p-2.5 text-sm text-ink">
              {t('vision.lowConfidence')}
            </p>
          )}
          {warnings.map((w) => (
            <p key={w} className="text-sm text-warn">
              ⚠ {w}
            </p>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={swapOrientation}>
              {t('vision.swapOrientation')}
            </Button>
            <span className="text-xs text-muted">{t('vision.swapHint')}</span>
          </div>
        </div>
      )}

      {showEditor && (
        <div className="mt-3 rounded border border-line bg-panel2 p-3 text-sm text-ink">
          <p className="font-semibold">{t('vision.assumptionsTitle')}</p>
          <ul className="mt-1 list-inside list-disc space-y-1">
            <li>{t('vision.assumptionTurn')}</li>
            <li>{t('vision.assumptionCastling')}</li>
            <li>{t('vision.assumptionHistory')}</li>
          </ul>
        </div>
      )}

      {previewUrl && checked && (
        <figure className="mt-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={
              fileName ? t('vision.uploadedAlt', { name: fileName }) : t('vision.uploadedAltPlain')
            }
            className="max-h-72 w-auto max-w-full rounded border border-line object-contain"
          />
          {fileName && <figcaption className="mt-1 text-xs text-muted">{fileName}</figcaption>}
        </figure>
      )}

      {showEditor ? (
        <div className="mt-4">
          <BoardEditor
            key={editorKey}
            initialFen={editorFen}
            highlightSquares={review ? highlights : undefined}
            confirmLabel={t('vision.analyzePosition')}
            onFenChange={setCurrentFen}
            onDone={analyze}
            onCancel={reset}
          />
        </div>
      ) : (
        (phase.kind === 'idle' || phase.kind === 'error') && (
          <Button variant="secondary" className="mt-3" onClick={onOpenEditor}>
            {t('vision.openEditorManual')}
          </Button>
        )
      )}
    </div>
  );
}
