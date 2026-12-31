import { Button } from '@afilmory/ui'
import { FolderInput } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'

import { usePhotoLibraryStore } from './library/photo-library'
import { PhotoUploadButton } from './library/PhotoUploadButton'

type PhotoPageScaffoldProps = {
  onOpenImport: () => void
  children: ReactNode
}

/** Photos header: "N photos on your gallery · M need attention", Import from storage (secondary), Upload photos (primary). */
export function PhotoPageScaffold({ onOpenImport, children }: PhotoPageScaffoldProps) {
  const { t, i18n } = useTranslation()
  const { assets, availableTags } = usePhotoLibraryStore(
    useShallow(state => ({ assets: state.assets, availableTags: state.availableTags })),
  )
  const total = assets?.length ?? 0
  const attention = assets?.filter(asset => asset.syncStatus === 'conflict').length ?? 0
  const format = (value: number) => value.toLocaleString(i18n.language)
  const description = assets
    ? attention > 0
      ? t('photos.page.summary-attention', { total: format(total), count: format(attention) })
      : t('photos.page.summary', { total: format(total) })
    : null

  return (
    <MainPageLayout title={t('nav.photos')} description={description}>
      <MainPageLayout.Actions>
        <Button type="button" variant="secondary" size="sm" onClick={onOpenImport}>
          <FolderInput className="size-3.5" />
          {t('photos.import.open')}
        </Button>
        <PhotoUploadButton availableTags={availableTags} />
      </MainPageLayout.Actions>

      {children}
    </MainPageLayout>
  )
}
