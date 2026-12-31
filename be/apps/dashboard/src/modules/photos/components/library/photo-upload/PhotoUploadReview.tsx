import { Button } from '@afilmory/ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import { Notice } from '~/components/ui-kit/Notice'
import { useCanReadBilling } from '~/modules/auth/hooks/useWorkspaceRole'
import { useTenantPlanQuery } from '~/modules/billing/hooks'

import { AutoSelect } from './AutoSelect'
import { usePhotoUploadStore } from './store'
import { startPhotoUpload } from './upload-job-store'
import { assessUploadFiles } from './upload-tray-state'
import { UploadFileList } from './UploadFileList'
import { deriveDirectoryFromTags, formatBytes, readRecentTags, rememberRecentTags } from './utils'

/** Upload Review (the one decision before sending): tags = folder, files over the plan's size flagged; Upload hands off to the tray. */
export function PhotoUploadReview() {
  const { t } = useTranslation()
  // Billing is owner-only: for an admin the plan is unknown, so nothing is flagged here and the server decides.
  const planQuery = useTenantPlanQuery({ enabled: useCanReadBilling() })
  const { files, entries, totalSize, hasMovFile, unmatchedMovFiles, availableTags, selectedTags } = usePhotoUploadStore(
    useShallow(state => ({
      files: state.files,
      entries: state.entries,
      totalSize: state.totalSize,
      hasMovFile: state.hasMovFile,
      unmatchedMovFiles: state.unmatchedMovFiles,
      availableTags: state.availableTags,
      selectedTags: state.selectedTags,
    })),
  )
  const closeModal = usePhotoUploadStore(state => state.closeModal)
  const setSelectedTags = usePhotoUploadStore(state => state.setSelectedTags)
  const removeEntry = usePhotoUploadStore(state => state.removeEntry)

  const maxUploadSizeMb = planQuery.data?.plan.quotas.maxUploadSizeMb ?? null
  const assessed = useMemo(() => assessUploadFiles(entries, maxUploadSizeMb), [entries, maxUploadSizeMb])
  const sendable = assessed.filter(entry => !entry.skipReason)
  const directory = deriveDirectoryFromTags(selectedTags)
  const limitLabel = maxUploadSizeMb === null ? null : formatBytes(maxUploadSizeMb * 1024 * 1024)

  const recentTags = useMemo(() => readRecentTags(), [])
  const tagOptions = useMemo(() => {
    const options = availableTags.map(tag => ({ label: tag, value: tag.toLowerCase() }))
    const priority = new Map(recentTags.map((tag, index) => [tag, index]))
    return options.toSorted(
      (a, b) =>
        (priority.get(a.value) ?? Number.POSITIVE_INFINITY) - (priority.get(b.value) ?? Number.POSITIVE_INFINITY),
    )
  }, [availableTags, recentTags])
  const hasUnmatched = unmatchedMovFiles.length > 0

  const handleUpload = () => {
    const skipped = assessed
      .filter(entry => entry.skipReason)
      .map(entry => ({ name: entry.name, size: entry.size, reason: 'upload_size' as const }))
    rememberRecentTags(selectedTags)
    const started = startPhotoUpload({
      files: sendable.map(entry => files[entry.index]),
      skipped,
      directory,
      planName: planQuery.data?.plan.name ?? null,
      maxUploadSizeMb,
    })
    if (started) {
      closeModal()
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 className="text-text text-base font-semibold">
          {t('photos.upload.review.title', { count: files.length })}
        </h2>
        <p className="text-text-secondary mt-0.5 text-xs">
          {t('photos.upload.review.caption', { size: formatBytes(totalSize) })}
        </p>
      </div>

      {hasUnmatched ? (
        <Notice tone="bad" title={t('photos.upload.review.mov-unmatched')}>
          {unmatchedMovFiles.map(file => file.name).join(', ')}
        </Notice>
      ) : hasMovFile ? (
        <p className="text-text-tertiary text-xs">{t('photos.upload.review.mov-detected')}</p>
      ) : null}

      <div className="space-y-1.5">
        <span className="text-text text-sm font-medium">{t('photos.upload.review.tags')}</span>
        <AutoSelect
          options={tagOptions}
          value={selectedTags}
          onChange={setSelectedTags}
          placeholder={t('photos.upload.review.tags-placeholder')}
        />
        <p className="text-text-tertiary text-xs">
          {directory
            ? t('photos.upload.review.tags-help-path', { path: directory })
            : t('photos.upload.review.tags-help')}
        </p>
      </div>

      <UploadFileList entries={assessed} limitLabel={limitLabel} onRemoveEntry={removeEntry} />

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={closeModal}>
          {t('photos.upload.review.cancel')}
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={handleUpload}
          disabled={hasUnmatched || sendable.length === 0}
        >
          {t('photos.upload.review.submit', { count: sendable.length })}
        </Button>
      </div>
    </div>
  )
}
