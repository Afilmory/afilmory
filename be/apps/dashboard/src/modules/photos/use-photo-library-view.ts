import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import type { PhotoLibraryView, PhotoSort } from './photo-library-view'
import { PHOTO_SORTS } from './photo-library-view'

/** Search param values of /photos: ?filter=attention, ?tag=, ?camera=, ?sort=, ?photo=<asset id> (sheet), ?sheet=import. */
export const PHOTO_ATTENTION_FILTER = 'attention'
export const PHOTO_IMPORT_SHEET = 'import'

type ParamPatch = Partial<Record<'filter' | 'tag' | 'camera' | 'sort' | 'photo' | 'sheet', string | null>>

/** Library view state kept in the URL so Home and the sidebar can link straight to a filter or a photo. */
export function usePhotoLibraryView() {
  const [searchParams, setSearchParams] = useSearchParams()

  const view = useMemo<PhotoLibraryView>(() => {
    const sort = searchParams.get('sort') as PhotoSort | null
    return {
      attention: searchParams.get('filter') === PHOTO_ATTENTION_FILTER,
      tag: searchParams.get('tag'),
      camera: searchParams.get('camera'),
      sort: sort && PHOTO_SORTS.includes(sort) ? sort : 'uploaded-desc',
    }
  }, [searchParams])

  const patch = useCallback(
    (values: ParamPatch) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(values)) {
          if (value) {
            next.set(key, value)
          }
          else {
            next.delete(key)
          }
        }
        return next
      })
    },
    [setSearchParams],
  )

  return {
    view,
    openPhotoId: searchParams.get('photo'),
    importOpen: searchParams.get('sheet') === PHOTO_IMPORT_SHEET,
    patch,
  }
}
