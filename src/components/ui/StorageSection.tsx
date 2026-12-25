'use client';

import { useCallback, useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import { formatFileSize } from '@/engine/engineManifest';
import { useMessages } from '@/i18n/useMessages';
import {
  clearEngineFileCaches,
  getStorageReport,
  requestPersistentStorage,
  type StorageReport,
} from '@/lib/storage';

/**
 * Storage section of the Settings drawer (Prompt 9): per-area usage
 * (downloaded engine files, saved reviews, position cache, browser total),
 * persistent-storage request, and a confirmed clear of the engine files.
 */
export default function StorageSection() {
  const { t, locale } = useMessages();
  const [report, setReport] = useState<StorageReport | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  const [refused, setRefused] = useState(false);

  const refresh = useCallback(() => {
    void getStorageReport().then((r) => {
      setReport(r);
      // Persisted storage is never revoked mid-session: once granted (here
      // or via the first saved review), don't let a later report read
      // downgrade the displayed state.
      setPersisted((prev) => (prev === true ? true : r.persisted));
    });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleClear = () => {
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    setConfirmingClear(false);
    void clearEngineFileCaches().then(refresh);
  };

  const handlePersist = () => {
    void requestPersistentStorage().then((ok) => {
      setPersisted(ok);
      setRefused(!ok);
      refresh();
    });
  };

  return (
    <div className="py-2 text-sm">
      <dl className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">{t('settings.storageEngineFiles')}</dt>
          <dd className="tabular-nums text-ink">
            {report ? formatFileSize(report.engineBytes, locale) : '…'}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">{t('settings.storageSavedReviews')}</dt>
          <dd className="tabular-nums text-ink">
            {report
              ? t('settings.countAndSize', {
                  count: report.reviewsCount,
                  size: formatFileSize(report.reviewsApproxBytes, locale),
                })
              : '…'}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">{t('settings.storagePositionCache')}</dt>
          <dd className="tabular-nums text-ink">
            {report
              ? t('settings.countAndSize', {
                  count: report.positionsCount,
                  size: formatFileSize(report.positionsApproxBytes, locale),
                })
              : '…'}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">{t('settings.storageTotal')}</dt>
          <dd className="tabular-nums text-ink">
            {report?.totalUsage != null
              ? report.totalQuota != null
                ? t('settings.storageTotalFull', {
                    usage: formatFileSize(report.totalUsage, locale),
                    quota: formatFileSize(report.totalQuota, locale),
                  })
                : t('settings.storageTotalOnly', {
                    usage: formatFileSize(report.totalUsage, locale),
                  })
              : t('common.notReported')}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">{t('settings.storagePersistent')}</dt>
          <dd className="text-ink">
            {persisted == null ? t('common.unknown') : persisted ? t('common.on') : t('common.off')}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={handlePersist}>
          {t('settings.keepPersistent')}
        </Button>
        <Button variant={confirmingClear ? 'danger' : 'secondary'} onClick={handleClear}>
          {confirmingClear ? t('settings.confirmClear') : t('settings.clearEngineFiles')}
        </Button>
      </div>
      <p role="status" className="mt-1.5 text-xs leading-relaxed empty:sr-only">
        {refused && t('settings.persistentRefused')}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{t('settings.storageClearHelp')}</p>
    </div>
  );
}
