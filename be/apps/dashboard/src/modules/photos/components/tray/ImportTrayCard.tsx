import { Button } from '@afilmory/ui'
import { FolderInput } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { StatusBadge } from '~/components/ui-kit/StatusBadge'

import type { ImportRunState } from '../sync/import-job-store'
import { dismissImportRun, startImport, toggleImportTrayCollapsed } from '../sync/import-job-store'
import { ImportFailureActions } from '../sync/ImportFailureActions'
import { useImportRunLine } from '../sync/use-import-run-line'
import { TrayCard, TrayProgress } from './TrayCard'

/** The live storage import in the tray: progress, then what it did and where to review it. */
export function ImportTrayCard({ run }: { run: ImportRunState }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const lineOf = useImportRunLine()

  if (run.phase === 'running') {
    const progress = run.total > 0 ? Math.min(1, run.processed / run.total) : 0
    return (
      <TrayCard
        title={
          run.collapsed
            ? t('photos.upload.tray.progress', { done: run.processed, total: run.total })
            : t('photos.import.tray.running')
        }
        icon={run.collapsed ? <FolderInput className="text-text-secondary size-3.5" /> : null}
        collapsed={run.collapsed}
        onToggleCollapsed={toggleImportTrayCollapsed}
      >
        <p className="text-text-secondary mt-1 mb-2.5 text-xs">
          {t('photos.import.tray.running-caption', { done: run.processed, total: run.total })}
        </p>
        <TrayProgress value={progress} />
      </TrayCard>
    )
  }

  if (run.phase === 'failed') {
    return (
      <TrayCard
        title={t('photos.import.tray.stopped')}
        icon={<StatusBadge tone="bad">{t('photos.upload.tray.failed')}</StatusBadge>}
        onDismiss={dismissImportRun}
      >
        <p className="text-text-secondary mt-1.5 text-xs break-words">{run.failure?.message}</p>
        <div className="mt-3 flex gap-2">
          {run.failure ? <ImportFailureActions failure={run.failure} /> : null}
          <Button type="button" variant="secondary" size="sm" onClick={() => void startImport()}>
            {t('photos.upload.tray.retry')}
          </Button>
        </div>
      </TrayCard>
    )
  }

  const conflicts = run.summary?.conflicts ?? 0
  return (
    <TrayCard
      title={t('photos.import.tray.done')}
      icon={<StatusBadge tone={conflicts > 0 ? 'warn' : 'ok'}>{t('photos.import.history.done')}</StatusBadge>}
      onDismiss={dismissImportRun}
    >
      {run.summary ? <p className="text-text-secondary mt-1.5 text-xs">{lineOf(run.summary)}</p> : null}
      <div className="mt-3 flex gap-2">
        {conflicts > 0 ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              dismissImportRun()
              navigate('/photos?filter=attention')
            }}
          >
            {t('photos.import.tray.review')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            dismissImportRun()
            navigate('/photos')
          }}
        >
          {t('photos.upload.tray.show-in-photos')}
        </Button>
      </div>
    </TrayCard>
  )
}
