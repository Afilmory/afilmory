import { Button } from '@afilmory/ui'
import { Upload } from 'lucide-react'
import type { ChangeEventHandler } from 'react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { presentPhotoUploadReview } from './photo-upload/present'

export const PHOTO_UPLOAD_ACCEPT = 'image/*,.heic,.HEIC,.heif,.HEIF,.hif,.HIF,.mov,.MOV'

/** "Upload photos" (primary): picks files and opens the Review modal. */
export function PhotoUploadButton({ availableTags }: { availableTags: string[] }) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement | null>(null)

  const handleChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    const { files } = event.currentTarget
    if (files && files.length > 0) {
      presentPhotoUploadReview(Array.from(files), availableTags)
    }
    event.currentTarget.value = ''
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        multiple
        accept={PHOTO_UPLOAD_ACCEPT}
        onChange={handleChange}
      />
      <Button type="button" variant="primary" size="sm" onClick={() => inputRef.current?.click()}>
        <Upload className="size-3.5" />
        {t('photos.page.upload')}
      </Button>
    </>
  )
}
