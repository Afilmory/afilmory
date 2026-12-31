import type { PhotoAssetListItem } from '../../../types'

export type PhotoLibraryState = {
  assets: PhotoAssetListItem[] | undefined
  isLoading: boolean
  /** The list request failed; the grid shows a red notice with Try again (spec D6). */
  loadError: unknown
  isRefetching: boolean
  isDeleting: boolean
  availableTags: string[]
  libraryTotalCount: number
  selectedIds: string[]
}

export const initialPhotoLibraryState: PhotoLibraryState = {
  assets: undefined,
  isLoading: false,
  loadError: null,
  isRefetching: false,
  isDeleting: false,
  availableTags: [],
  libraryTotalCount: 0,
  selectedIds: [],
}
