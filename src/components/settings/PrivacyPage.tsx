'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Row, Toggle } from '@/components/settings/controls';
import { Brand } from '@/components/ui/AppHeader';
import Button from '@/components/ui/Button';
import ProblemDetails from '@/components/ui/ProblemDetails';
import { isDictionaryLoaded } from '@/i18n';
import { PRIVACY } from '@/i18n/privacy';
import { useMessages } from '@/i18n/useMessages';
import { reportsBlockedByBrowser } from '@/lib/problems';
import { deleteEverything } from '@/lib/storage';
import { useSettingsStore } from '@/store/settingsStore';

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="mt-4 rounded-base bg-panel p-4 shadow-lg sm:p-5">
      <h2 className="text-base font-bold">{heading}</h2>
      <div className="mt-2 space-y-2 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function PrivacyPage(): React.JSX.Element {
  const { t, locale } = useMessages();
  // Switches together with the shared texts and <html lang>.
  const text = PRIVACY[isDictionaryLoaded(locale) ? locale : 'en'];
  const errorReports = useSettingsStore((s) => s.settings.errorReports);
  const update = useSettingsStore((s) => s.update);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => setBlocked(reportsBlockedByBrowser()), []);
  const [removal, setRemoval] = useState<'idle' | 'confirming' | 'failed'>('idle');

  const remove = () => {
    if (removal !== 'confirming') return setRemoval('confirming');
    deleteEverything().then(
      // A full load: nothing in memory can write the old data back.
      () => window.location.assign('/'),
      () => setRemoval('failed'),
    );
  };

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="mx-auto max-w-3xl px-3 pt-2 sm:px-4">
        <Brand />
      </header>
      <main className="mx-auto max-w-3xl px-3 pb-10 pt-4 sm:px-4">
        <h1 className="text-2xl font-bold">{text.title}</h1>
        <p className="mt-2 leading-relaxed">{text.intro}</p>
        <Section heading={text.device.heading}>
          <List items={text.device.items} />
        </Section>
        <Section heading={text.server.heading}>
          <List items={text.server.items} />
        </Section>
        <Section heading={text.links.heading}>
          <p>{text.links.body}</p>
        </Section>
        <Section heading={text.reports.heading}>
          <p>{text.reports.body}</p>
          {blocked ? (
            <p className="font-semibold">{text.reports.blocked}</p>
          ) : (
            <Row label={text.reports.toggle}>
              <Toggle
                label={text.reports.toggle}
                checked={errorReports}
                onChange={(on) => update({ errorReports: on })}
              />
            </Row>
          )}
        </Section>
        <Section heading={text.remove.heading}>
          <p>{text.remove.body}</p>
          <Button variant={removal === 'confirming' ? 'danger' : 'secondary'} onClick={remove}>
            {removal === 'confirming' ? text.remove.confirm : text.remove.button}
          </Button>
          {removal === 'failed' && (
            <p role="alert" className="font-semibold">
              {text.remove.failed}
            </p>
          )}
        </Section>
        <Section heading={t('help.reportTitle')}>
          <ProblemDetails />
        </Section>
      </main>
    </div>
  );
}
