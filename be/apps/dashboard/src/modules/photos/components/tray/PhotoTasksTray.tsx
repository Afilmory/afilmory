import { useTranslation } from 'react-i18next'
import { useBeforeUnload } from 'react-router'

import { usePhotoUploadJob } from '../library/photo-upload/upload-job-store'
import { useImportRun } from '../sync/import-job-store'
import { ImportTrayCard } from './ImportTrayCard'
import { LEAVE_MESSAGE_KEYS } from './photo-tasks-leave'
import { UploadTrayCard } from './UploadTrayCard'
import { usePhotoTasksLeaveReason } from './use-photo-tasks-leave'

/** Bottom-right tray on every tenant page: the running upload and storage import (spec-tray); leaving asks while either runs. */
export function PhotoTasksTray() {
  const { t } = useTranslation()
  const uploadJob = usePhotoUploadJob()
  const importRun = useImportRun()
  const leaveReason = usePhotoTasksLeaveReason()

  useBeforeUnload((event) => {
    if (!leaveReason) {
      return
    }
    event.preventDefault()
    event.returnValue = t(LEAVE_MESSAGE_KEYS[leaveReason])
  })

  if (!uploadJob && !importRun) {
    return null
  }
  return (
    // An open SideSheet (420px, z-40) would hide the tray: on wide screens the tray moves left of the sheet,
    // on narrow ones (the sheet fills the width) it sits above it.
    <div className="pointer-events-none fixed right-6 bottom-6 z-30 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-3 [body:has([data-side-sheet])_&]:z-50 lg:[body:has([data-side-sheet])_&]:right-[444px]">
      {importRun ? <ImportTrayCard run={importRun} /> : null}
      {uploadJob ? <UploadTrayCard job={uploadJob} /> : null}
    </div>
  )
}
