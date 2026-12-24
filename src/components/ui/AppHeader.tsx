'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/Icon';
import ThemeToggle from '@/components/ui/ThemeToggle';
import { useMessages } from '@/i18n/useMessages';
import { useSettingsStore } from '@/store/settingsStore';

export function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = useMessages();
  return (
    <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2.5">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-base bg-accent text-xl font-black text-onaccent shadow-key"
        aria-hidden
      >
        ♞
      </span>
      <span
        className={`truncate text-lg font-bold tracking-tight ${compact ? 'max-[400px]:sr-only' : ''}`}
      >
        {t('common.appName')}
      </span>
    </Link>
  );
}

/** Top bar of the home and review pages: brand, page actions, theme, settings. */
export default function AppHeader({
  className = '',
  onOpenSettings,
  children,
}: {
  className?: string;
  onOpenSettings: () => void;
  children?: ReactNode;
}) {
  const { t } = useMessages();
  const theme = useSettingsStore((s) => s.settings.theme);
  const update = useSettingsStore((s) => s.update);
  return (
    <header
      className={`mx-auto flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 ${className}`}
    >
      {/* Shrinks to its logo first; large text then wraps the buttons below. */}
      <div className="flex min-w-0 flex-1 basis-9">
        <Brand compact={!!children} />
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {children}
        <ThemeToggle
          theme={theme}
          onToggle={() => update({ theme: theme === 'dark' ? 'light' : 'dark' })}
        />
        <Button variant="secondary" size="sm" onClick={onOpenSettings}>
          <Icon name="settings" className="h-5 w-5 sm:hidden" />
          <span className="max-sm:sr-only">{t('common.settings')}</span>
        </Button>
      </div>
    </header>
  );
}
