import type { ModalComponent } from '@afilmory/ui'

import { PhotoUploadReview } from './photo-upload/PhotoUploadReview'
import { PhotoUploadStoreProvider } from './photo-upload/store'

type PhotoUploadConfirmModalProps = {
  files: File[]
  availableTags: string[]
}

export const PhotoUploadConfirmModal: ModalComponent<PhotoUploadConfirmModalProps> = ({ files, availableTags, dismiss }) => {
  return (
    <PhotoUploadStoreProvider files={files} availableTags={availableTags} onClose={dismiss}>
      <PhotoUploadReview />
    </PhotoUploadStoreProvider>
  )
}

PhotoUploadConfirmModal.contentClassName = 'w-[min(520px,92vw)]'
