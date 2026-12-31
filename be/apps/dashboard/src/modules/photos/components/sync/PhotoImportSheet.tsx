import { Button } from '@afilmory/ui'
import { RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { usePhotoSyncAutoRunValue, useSetPhotoSyncAutoRun } from '~/atoms/photo-sync'
import { Notice } from '~/components/ui-kit/Notice'
import { useStorageProvidersQuery } from '~/modules/storage-providers/hooks'

import { isImportBusy, runImportPreview, startImport, useImportPreview, useImportRun } from './import-job-store'
import type { ImportPreview } from './import-preview'
import { summarizeImportPreview } from './import-preview'
import { ImportFailureActions } from './ImportFailureActions'
import { ImportHistory } from './ImportHistory'

const SKIP_KEYS = {
  library_items: 'photos.import.skip.library_items',
  monthly_process: 'photos.import.skip.monthly_process',
  sync_object_size: 'photos.import.skip.sync_object_size',
} as const satisfies Record<string, I18nKeys>

function Stat({ label, value }: { label: string, value: number }) {
  const { i18n } = useTranslation()
  return (
    <div>
      <div className="text-text-secondary text-xs">{label}</div>
      <div className="text-text mt-0.5 text-2xl font-semibold tabular-nums">{value.toLocaleString(i18n.language)}</div>
    </div>
  )
}

function PreviewResult({ preview, busy }: { preview: ImportPreview, busy: boolean }) {
  const { t } = useTranslation()
  const flagCount = preview.changedCount + preview.missingCount
  return (
    <>
      <div className="mt-2.5 grid grid-cols-3 gap-4">
        <Stat label={t('photos.import.preview.new')} value={preview.newCount} />
        <Stat label={t('photos.import.preview.changed')} value={preview.changedCount} />
        <Stat label={t('photos.import.preview.missing')} value={preview.missingCount} />
      </div>
      {Object.entries(preview.skippedByReason).map(([reason, count]) => (
        <p key={reason} className="text-text-tertiary mt-1.5 text-xs">
          {reason in SKIP_KEYS
            ? t(SKIP_KEYS[reason as keyof typeof SKIP_KEYS], { count })
            : t('photos.import.skip.other', { count })}
        </p>
      ))}
      {preview.upToDate ? (
        <p className="text-text-secondary mt-2 text-sm">{t('photos.import.preview.up-to-date')}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {preview.upToDate ? null : (
          <Button type="button" variant="primary" size="sm" disabled={busy} onClick={() => void startImport()}>
            {preview.importCount > 0
              ? t('photos.import.action.import', { count: preview.importCount })
              : flagCount > 0
                ? t('photos.import.action.flag', { count: flagCount })
                : t('photos.import.action.update')}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void runImportPreview()}>
          <RefreshCw className="size-3.5" />
          {t('photos.import.preview.check-again')}
        </Button>
      </div>
    </>
  )
}

/** Import from storage (spec "Import from storage", board photos-import): dry-run preview, live import in the tray, history. */
export function PhotoImportSheet() {
  const { t } = useTranslation()
  const preview = useImportPreview()
  const run = useImportRun()
  const providersQuery = useStorageProvidersQuery()
  const autoRun = usePhotoSyncAutoRunValue()
  const setAutoRun = useSetPhotoSyncAutoRun()
  const busy = preview.status === 'running' || run?.phase === 'running'

  const activeProvider = providersQuery.data?.providers.find(
    provider => provider.id === providersQuery.data?.activeProviderId,
  )
  const storageName = activeProvider?.name?.trim() || t('photos.import.your-storage')

  // Storage setup sends the owner here with a pending run; otherwise opening the sheet previews once.
  useEffect(() => {
    if (autoRun) {
      setAutoRun(null)
      if (autoRun === 'apply') {
        void startImport()
        return
      }
      void runImportPreview()
      return
    }
    if (preview.status === 'idle' && !isImportBusy()) {
      void runImportPreview()
    }
    // Only on open and when a run request arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun])

  return (
    <>
      <p className="text-text-secondary text-xs">{t('photos.import.caption', { storage: storageName })}</p>

      <div className="border-fill-tertiary bg-background rounded-lg border px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-text text-sm font-semibold">{t('photos.import.preview.title')}</span>
          {preview.status === 'ready' ? (
            <span className="text-text-tertiary text-xs">{t('photos.import.preview.nothing-written')}</span>
          ) : null}
        </div>

        {run?.phase === 'running' ? (
          <p className="text-text-secondary mt-2 text-sm">{t('photos.import.running')}</p>
        ) : preview.status === 'running' ? (
          <p className="text-text-secondary mt-2 animate-pulse text-sm">{t('photos.import.preview.checking')}</p>
        ) : preview.status === 'failed' ? (
          <Notice
            tone="bad"
            className="mt-2.5"
            title={t('photos.import.preview.error')}
            onRetry={() => void runImportPreview()}
            actions={<ImportFailureActions failure={preview.failure} />}
          >
            {preview.failure.message}
          </Notice>
        ) : preview.status === 'ready' ? (
          <PreviewResult preview={summarizeImportPreview(preview.result)} busy={busy} />
        ) : (
          <>
            <p className="text-text-secondary mt-2 text-sm">{t('photos.import.preview.intro')}</p>
            <Button type="button" variant="primary" size="sm" className="mt-3" onClick={() => void runImportPreview()}>
              {t('photos.import.preview.check')}
            </Button>
          </>
        )}
      </div>

      <ImportHistory />

      <p className="text-text-tertiary text-xs">{t('photos.import.footnote')}</p>
    </>
  )
}
