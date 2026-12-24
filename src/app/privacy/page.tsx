import type { Metadata } from 'next';
import PrivacyPage from '@/components/settings/PrivacyPage';
import { PRIVACY } from '@/i18n/privacy';

export const metadata: Metadata = {
  title: 'Privacy and error reports — Chess Review',
  description: PRIVACY.en.description,
};

export default function Page(): React.JSX.Element {
  return <PrivacyPage />;
}
