import { Modal } from '@afilmory/ui'
import { toast } from 'sonner'

import { getI18n } from '~/i18n'

import { PhotoUploadConfirmModal } from '../PhotoUploadConfirmModal'
import { isPhotoUploadBusy } from './upload-job-store'

/** Opens the upload Review for picked or dropped files; one upload runs at a time. */
export function presentPhotoUploadReview(files: File[], availableTags: string[]) {
  if (isPhotoUploadBusy()) {
    toast.info(getI18n().t('photos.library.dnd.disabled'))
    return
  }
  Modal.present(PhotoUploadConfirmModal, { files, availableTags }, { dismissOnOutsideClick: false })
}
