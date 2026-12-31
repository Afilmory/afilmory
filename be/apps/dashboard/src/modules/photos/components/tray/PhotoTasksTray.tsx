import { useTranslation } from 'react-i18next'
import { useBeforeUnload } from 'react-router'

import { usePhotoUploadJob } from '../library/photo-upload/upload-job-store'
import { useImportRun } from '../sync/import-job-store'
import { ImportTrayCard } from './ImportTrayCard'
import { UploadTrayCard } from './UploadTrayCard'

/** Bottom-right tray on every tenant page: the running upload and storage import (spec-tray); leaving asks while either runs. */
export function PhotoTasksTray() {
  const { t } = useTranslation()
  const uploadJob = usePhotoUploadJob()
  const importRun = useImportRun()
  const uploading = uploadJob?.phase === 'sending' || uploadJob?.phase === 'processing'
  const importing = importRun?.phase === 'running'

  useBeforeUnload((event) => {
    if (!uploading && !importing) {
      return
    }
    event.preventDefault()
    event.returnValue = uploading ? t('photos.upload.tray.leave') : t('photos.import.tray.leave')
  })

  if (!uploadJob && !importRun) {
    return null
  }
  return (
    <div className="pointer-events-none fixed right-6 bottom-6 z-30 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-3">
      {importRun ? <ImportTrayCard run={importRun} /> : null}
      {uploadJob ? <UploadTrayCard job={uploadJob} /> : null}
    </div>
  )
}
