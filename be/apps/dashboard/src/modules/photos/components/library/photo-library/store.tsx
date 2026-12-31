import type { ReactNode } from 'react'
import { createContext, use, useEffect, useRef } from 'react'
import type { StoreApi } from 'zustand'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { useDeletePhotoAssetsMutation, usePhotoAssetListQuery } from '../../../hooks'
import { getPhotoTags } from '../../../photo-library-view'
import type { PhotoAssetListItem } from '../../../types'
import type { PhotoLibraryAction, PhotoLibraryDeps } from './action'
import { PhotoLibraryActionImpl } from './action'
import type { PhotoLibraryState } from './initialState'
import { initialPhotoLibraryState } from './initialState'

export type PhotoLibraryStoreState = PhotoLibraryState & PhotoLibraryAction
export type PhotoLibraryStore = StoreApi<PhotoLibraryStoreState>

type PhotoLibraryProviderProps = {
  children: ReactNode
}

const PhotoLibraryStoreContext = createContext<PhotoLibraryStore | null>(null)

function createPhotoLibraryStore(deps: PhotoLibraryDeps): PhotoLibraryStore {
  return createStore<PhotoLibraryStoreState>((set, get) => ({
    ...initialPhotoLibraryState,
    ...new PhotoLibraryActionImpl(set, get, deps),
  }))
}

function deriveAvailableTags(assets: PhotoAssetListItem[] | undefined) {
  if (!assets || assets.length === 0) {
    return []
  }
  const tagSet = new Set<string>()
  for (const asset of assets) {
    for (const tag of getPhotoTags(asset)) {
      tagSet.add(tag)
    }
  }
  return Array.from(tagSet).sort((a, b) => a.localeCompare(b))
}

export function PhotoLibraryProvider({ children }: PhotoLibraryProviderProps) {
  const listQuery = usePhotoAssetListQuery()
  const deleteMutation = useDeletePhotoAssetsMutation()

  const refetchListRef = useRef(listQuery.refetch)
  useEffect(() => {
    refetchListRef.current = listQuery.refetch
  }, [listQuery.refetch])

  const deleteMutationRef = useRef(deleteMutation)
  useEffect(() => {
    deleteMutationRef.current = deleteMutation
  }, [deleteMutation])

  const storeRef = useRef<PhotoLibraryStore | null>(null)
  if (!storeRef.current) {
    storeRef.current = createPhotoLibraryStore({
      requestDeleteAssets: (ids, options) =>
        deleteMutationRef.current.mutateAsync({
          ids,
          deleteFromStorage: options?.deleteFromStorage ?? false,
        }),
      refetchAssets: () => {
        void refetchListRef.current()
      },
    })
  }

  const store = storeRef.current

  useEffect(() => {
    store.setState({
      assets: listQuery.data,
      libraryTotalCount: listQuery.data?.length ?? 0,
      availableTags: deriveAvailableTags(listQuery.data),
      isLoading: listQuery.isLoading,
      loadError: listQuery.isError && !listQuery.data ? listQuery.error : null,
      isRefetching: listQuery.isRefetching,
    })
  }, [store, listQuery.data, listQuery.isLoading, listQuery.isError, listQuery.error, listQuery.isRefetching])

  useEffect(() => {
    store.setState({ isDeleting: deleteMutation.isPending })
  }, [store, deleteMutation.isPending])

  return <PhotoLibraryStoreContext value={store}>{children}</PhotoLibraryStoreContext>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePhotoLibraryStore<T>(selector: (state: PhotoLibraryStoreState) => T): T {
  const store = use(PhotoLibraryStoreContext)
  if (!store) {
    throw new Error('PhotoLibraryProvider is missing in the component tree')
  }
  return useStore(store, selector)
}
