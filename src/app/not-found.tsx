'use client';

import MessagePage from '@/components/ui/MessagePage';
import { useMessages } from '@/i18n/useMessages';

export default function NotFound(): React.JSX.Element {
  const { t } = useMessages();
  return (
    <MessagePage
      title={t('common.notFoundTitle')}
      body={t('common.notFoundBody')}
      homeLabel={t('common.backHome')}
    />
  );
}
