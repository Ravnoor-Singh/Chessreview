'use client';

import { useEffect, useState } from 'react';
import Button, { buttonClass } from '@/components/ui/Button';
import { useMessages } from '@/i18n/useMessages';
import { copyText } from '@/lib/export';
import { browserName, BUILD_ID, recentProblems } from '@/lib/problems';
import { useAnalysisStore } from '@/store/analysisStore';

const NEW_ISSUE_URL = 'https://github.com/Ravnoor-Singh/Chessreview/issues/new?template=bug.yml';

/** Only what the app knows about itself: no address, game, name or error message. */
function details(locale: string): string {
  const { engineReady, engineMode, engineVersion } = useAnalysisStore.getState();
  return [
    `App version: ${BUILD_ID}`,
    `Page: ${window.location.pathname}`,
    `Browser: ${browserName() ?? 'other'}`,
    `Language: ${locale}`,
    `Engine: ${engineReady ? `${engineVersion ?? 'unknown version'}, ${engineMode}` : 'not loaded'}`,
    `Cross-origin isolated: ${window.crossOriginIsolated ? 'yes' : 'no'}`,
    `Processor threads: ${navigator.hardwareConcurrency ?? 'unknown'}`,
    `Offline support: ${navigator.serviceWorker?.controller ? 'on' : 'off'}`,
    `Problems since the page was loaded: ${recentProblems().join('; ') || 'none'}`,
  ].join('\n');
}

/** Technical details a person can read, copy and post themselves. */
export default function ProblemDetails(): React.JSX.Element {
  const { t, locale } = useMessages();
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  // After mounting: the server does not know the browser.
  useEffect(() => setText(details(locale)), [locale]);

  return (
    <div className="text-sm">
      <p className="leading-relaxed text-muted">{t('help.reportBody')}</p>
      <pre
        tabIndex={0}
        aria-label={t('help.details')}
        className="mt-3 overflow-x-auto rounded-base bg-panel2 p-3 text-xs leading-relaxed"
      >
        {text}
      </pre>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          onClick={() =>
            void copyText(text).then((ok) =>
              setStatus(t(ok ? 'help.detailsCopied' : 'review.copyFailed')),
            )
          }
        >
          {t('help.copyDetails')}
        </Button>
        <a
          href={NEW_ISSUE_URL}
          target="_blank"
          rel="noreferrer"
          className={buttonClass('secondary')}
        >
          {t('help.openIssue')}
        </a>
        <span role="status">{status}</span>
      </div>
    </div>
  );
}
