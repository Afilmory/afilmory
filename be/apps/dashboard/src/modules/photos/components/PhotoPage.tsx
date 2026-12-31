import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { SideSheet } from '~/components/ui-kit/SideSheet'

import { PhotoLibraryProvider } from './library/photo-library'
import { PhotoLibraryDropUpload } from './library/PhotoLibraryDropUpload'
import { PhotoLibraryGrid } from './library/PhotoLibraryGrid'
import { PhotoPageScaffold } from './PhotoPageScaffold'
import { PhotoSyncTab } from './tabs/PhotoSyncTab'

/** Search param value that opens the import sheet: /photos?sheet=import. */
export const PHOTO_IMPORT_SHEET = 'import'

/** /photos: the library grid; "Import from storage" opens the storage sync in a side sheet (?sheet=import). */
export function PhotoPage() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const importOpen = searchParams.get('sheet') === PHOTO_IMPORT_SHEET

  const setImportOpen = useCallback(
    (open: boolean) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        if (open) {
          next.set('sheet', PHOTO_IMPORT_SHEET)
        }
        else {
          next.delete('sheet')
        }
        return next
      })
    },
    [setSearchParams],
  )
  const openImport = useCallback(() => setImportOpen(true), [setImportOpen])
  const closeImport = useCallback(() => setImportOpen(false), [setImportOpen])

  return (
    <PhotoLibraryProvider isActive>
      <PhotoPageScaffold onOpenImport={openImport}>
        <PhotoLibraryDropUpload />
        <PhotoLibraryGrid />
        <SideSheet
          open={importOpen}
          onClose={closeImport}
          ariaLabel={t('photos.import.title')}
          header={<h2 className="text-text text-base font-semibold">{t('photos.import.title')}</h2>}
        >
          <PhotoSyncTab />
        </SideSheet>
      </PhotoPageScaffold>
    </PhotoLibraryProvider>
  )
}
