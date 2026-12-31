/** Why leaving (closing the tab, logging out) would stop work in the tray; null when nothing would stop. */
export type PhotoTasksLeaveReason = 'upload' | 'import'

export function photoTasksLeaveReason(input: {
  uploadPhase: string | undefined
  importPhase: string | undefined
}): PhotoTasksLeaveReason | null {
  if (input.uploadPhase === 'sending' || input.uploadPhase === 'processing') {
    return 'upload'
  }
  if (input.importPhase === 'running') {
    return 'import'
  }
  return null
}

export const LEAVE_MESSAGE_KEYS = {
  upload: 'photos.upload.tray.leave',
  import: 'photos.import.tray.leave',
} as const satisfies Record<PhotoTasksLeaveReason, string>
