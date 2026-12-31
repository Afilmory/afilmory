import { usePhotoUploadJob } from '../library/photo-upload/upload-job-store'
import { useImportRun } from '../sync/import-job-store'
import { photoTasksLeaveReason } from './photo-tasks-leave'

/** The tray's leave guard state: what leaving now would stop (an upload first), or null. */
export function usePhotoTasksLeaveReason() {
  const uploadPhase = usePhotoUploadJob()?.phase
  const importPhase = useImportRun()?.phase
  return photoTasksLeaveReason({ uploadPhase, importPhase })
}
