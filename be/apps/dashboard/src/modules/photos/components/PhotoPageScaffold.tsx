import { Button } from '@afilmory/ui'
import { FolderInput } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'

import { PhotoLibraryActionBar } from './library/PhotoLibraryActionBar'

type PhotoPageScaffoldProps = {
  onOpenImport: () => void
  children: ReactNode
}

export function PhotoPageScaffold({ onOpenImport, children }: PhotoPageScaffoldProps) {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('nav.photos')} description={t('photos.page.description')}>
      <MainPageLayout.Actions>
        <Button type="button" variant="secondary" size="sm" onClick={onOpenImport}>
          <FolderInput className="size-3.5" />
          {t('photos.import.open')}
        </Button>
        <PhotoLibraryActionBar />
      </MainPageLayout.Actions>

      <div className="space-y-4 sm:space-y-6">{children}</div>
    </MainPageLayout>
  )
}
