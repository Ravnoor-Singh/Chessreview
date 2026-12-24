'use client';

import { useLayoutEffect } from 'react';
import Button from '@/components/ui/Button';
import MessagePage from '@/components/ui/MessagePage';
import ProblemDetails from '@/components/ui/ProblemDetails';
import { useMessages } from '@/i18n/useMessages';
import { reportProblem } from '@/lib/problems';

/** Shown instead of a page that crashed; saved reviews and settings are untouched. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}): React.JSX.Element {
  const { t } = useMessages();
  // Before the effects of the details below, which list this problem too.
  useLayoutEffect(() => {
    console.error(error);
    reportProblem('page/crash', error);
  }, [error]);
  return (
    <MessagePage
      alert
      title={t('common.errorTitle')}
      body={t('common.errorBody')}
      homeLabel={t('common.backHome')}
      details={<ProblemDetails />}
    >
      <Button onClick={reset}>{t('common.tryAgain')}</Button>
    </MessagePage>
  );
}
