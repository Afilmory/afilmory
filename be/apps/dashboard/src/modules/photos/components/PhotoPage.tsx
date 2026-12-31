import { clsxm } from '@afilmory/utils'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { SideSheet } from '~/components/ui-kit/SideSheet'

import { usePhotoLibraryView } from '../use-photo-library-view'
import { PhotoLibraryProvider } from './library/photo-library'
import { PhotoSheet } from './library/photo-sheet/PhotoSheet'
import { PhotoLibraryDropUpload } from './library/PhotoLibraryDropUpload'
import { PhotoLibraryGrid } from './library/PhotoLibraryGrid'
import { PhotoPageScaffold } from './PhotoPageScaffold'
import { PhotoImportSheet } from './sync/PhotoImportSheet'

/** /photos: library grid with filters; ?photo=<id> opens the photo sheet, ?sheet=import the import sheet. */
export function PhotoPage() {
  const { t } = useTranslation()
  const { importOpen, openPhotoId, patch } = usePhotoLibraryView()
  const sheetOpen = importOpen || Boolean(openPhotoId)
  const openImport = useCallback(() => patch({ sheet: 'import', photo: null }), [patch])
  const closeImport = useCallback(() => patch({ sheet: null }), [patch])

  return (
    <PhotoLibraryProvider>
      {/* A 420px sheet covers the right side: the page narrows beside it (sidebar 240 + sheet 420 + gutters 60). */}
      <div className={clsxm('transition-[max-width] duration-300', sheetOpen && 'lg:max-w-[calc(100vw-720px)]')}>
        <PhotoPageScaffold onOpenImport={openImport}>
          <PhotoLibraryDropUpload />
          <PhotoLibraryGrid />
          <PhotoSheet />
          <SideSheet
            open={importOpen}
            onClose={closeImport}
            ariaLabel={t('photos.import.title')}
            header={<h2 className="text-text text-base font-semibold">{t('photos.import.title')}</h2>}
          >
            {importOpen ? <PhotoImportSheet /> : null}
          </SideSheet>
        </PhotoPageScaffold>
      </div>
    </PhotoLibraryProvider>
  )
}
