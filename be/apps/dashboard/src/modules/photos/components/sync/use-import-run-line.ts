import { useTranslation } from 'react-i18next'

import type { PhotoSyncRunRecord } from '../../types'
import type { ImportRunPart } from './import-preview'
import { summarizeImportRun } from './import-preview'

const PART_KEYS = {
  added: 'photos.import.run.added',
  updated: 'photos.import.run.updated',
  removed: 'photos.import.run.removed',
  skipped: 'photos.import.run.skipped',
  attention: 'photos.import.run.attention',
  failed: 'photos.import.run.failed',
} as const satisfies Record<ImportRunPart, I18nKeys>

/** One line of the run summary ("40 added · 3 skipped"), shared by the history and the tray. */
export function useImportRunLine() {
  const { t } = useTranslation()
  return (summary: PhotoSyncRunRecord['summary']) => {
    const { parts } = summarizeImportRun({ summary } as PhotoSyncRunRecord)
    return parts.length > 0
      ? parts.map(([part, count]) => t(PART_KEYS[part], { count })).join(' · ')
      : t('photos.import.run.none')
  }
}
