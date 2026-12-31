import { Button } from '@afilmory/ui'
import { useAtomValue } from 'jotai'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import { viewportAtom } from '~/atoms/viewport'
import { Notice } from '~/components/ui-kit/Notice'
import { Panel } from '~/components/ui-kit/Panel'
import { getRequestErrorMessage } from '~/lib/errors'

import { usePhotoSyncConflictsQuery } from '../../hooks'
import { useNewPhotoIds } from '../../new-photos'
import { collectCameraNames, filterAndSortAssets } from '../../photo-library-view'
import { derivePhotoBadge } from '../../photo-status'
import type { PhotoAssetListItem } from '../../types'
import { usePhotoLibraryView } from '../../use-photo-library-view'
import { Masonry } from './Masonry'
import { usePhotoLibraryStore } from './photo-library'
import { PhotoCard } from './PhotoCard'
import { PhotoLibraryToolbar } from './PhotoLibraryToolbar'
import { PhotoSelectionBar } from './PhotoSelectionBar'

const GRID_GUTTER = 10

/** Library grid (4 columns, 3 with the sheet open): chips, error notice (D6), badges, click opens the photo sheet. */
export function PhotoLibraryGrid() {
  const { t } = useTranslation()
  const viewport = useAtomValue(viewportAtom)
  const { view, openPhotoId, importOpen, patch } = usePhotoLibraryView()
  const newPhotoIds = useNewPhotoIds()
  const conflictsQuery = usePhotoSyncConflictsQuery()

  const { assets, isLoading, loadError, isRefetching, selectedIds, toggleSelect, refetchAssets, availableTags }
    = usePhotoLibraryStore(
      useShallow(state => ({
        assets: state.assets,
        isLoading: state.isLoading,
        loadError: state.loadError,
        isRefetching: state.isRefetching,
        selectedIds: state.selectedIds,
        toggleSelect: state.toggleSelect,
        refetchAssets: state.refetchAssets,
        availableTags: state.availableTags,
      })),
    )

  const conflictTypes = useMemo(
    () => new Map((conflictsQuery.data ?? []).map(conflict => [conflict.id, conflict.payload?.type ?? null])),
    [conflictsQuery.data],
  )
  const allAssets = useMemo(() => assets ?? [], [assets])
  const visibleAssets = useMemo(() => filterAndSortAssets(allAssets, view), [allAssets, view])
  const cameras = useMemo(() => collectCameraNames(allAssets), [allAssets])
  const attentionCount = useMemo(() => allAssets.filter(asset => asset.syncStatus === 'conflict').length, [allAssets])
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const sheetOpen = Boolean(openPhotoId) || importOpen
  const columnCount = viewport.lg ? (sheetOpen ? 3 : 4) : viewport.sm ? 3 : 2

  const openAsset = (asset: PhotoAssetListItem) => patch({ photo: asset.id, sheet: null })
  const hasFilters = view.attention || Boolean(view.tag) || Boolean(view.camera)

  let content: ReactNode
  if (isLoading) {
    content = (
      <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}>
        {Array.from({ length: columnCount * 2 }, (_, i) => `photo-skeleton-${i}`).map(key => (
          <div key={key} className="bg-fill/40 aspect-[5/4] animate-pulse rounded-lg" />
        ))}
      </div>
    )
  }
  else if (loadError) {
    content = (
      <Notice tone="bad" title={t('photos.list.error')} onRetry={refetchAssets} retrying={isRefetching}>
        {getRequestErrorMessage(loadError)}
      </Notice>
    )
  }
  else if (allAssets.length === 0) {
    content = <Panel title={t('photos.library.empty.title')} description={t('photos.library.empty.description')} />
  }
  else if (visibleAssets.length === 0) {
    content = (
      <Panel
        title={
          view.attention && !view.tag && !view.camera ? t('photos.list.attention-empty') : t('photos.list.no-match')
        }
        actions={
          hasFilters ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => patch({ filter: null, tag: null, camera: null })}
            >
              {t('photos.list.clear-filters')}
            </Button>
          ) : null
        }
      />
    )
  }
  else {
    content = (
      <Masonry
        key={columnCount}
        items={visibleAssets}
        columnCount={columnCount}
        columnGutter={GRID_GUTTER}
        rowGutter={GRID_GUTTER}
        itemKey={asset => asset.id}
        render={({ data }) => (
          <PhotoCard
            asset={data}
            badge={derivePhotoBadge({
              syncStatus: data.syncStatus,
              conflictType: conflictTypes.get(data.id),
              isNew: newPhotoIds.has(data.photoId),
            })}
            isSelected={selectedSet.has(data.id)}
            isOpen={data.id === openPhotoId}
            selectionMode={selectedIds.length > 0}
            onOpen={openAsset}
            onToggleSelect={toggleSelect}
          />
        )}
      />
    )
  }

  return (
    <div className="space-y-3.5">
      <PhotoLibraryToolbar
        view={view}
        totalCount={allAssets.length}
        attentionCount={attentionCount}
        tags={availableTags}
        cameras={cameras}
        onChange={patch}
      />
      <PhotoSelectionBar visibleAssets={visibleAssets} conflictTypes={conflictTypes} />
      {content}
    </div>
  )
}
