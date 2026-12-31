import { Button, Modal } from '@afilmory/ui'
import { Tags, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import type { PhotoAssetListItem, PhotoSyncConflictType } from '../../types'
import { usePhotoLibraryStore } from './photo-library'
import { PhotoBulkConflictActions } from './PhotoBulkConflictActions'
import { PhotoTagEditorModal } from './PhotoTagEditorModal'

type PhotoSelectionBarProps = {
  visibleAssets: PhotoAssetListItem[]
  /** Conflict type by photo id, for the bulk outcome actions. */
  conflictTypes: ReadonlyMap<string, PhotoSyncConflictType | null>
}

/** Bulk actions while photos are selected: conflict outcomes, Edit tags, Delete (prompt per D10), select all, clear. */
export function PhotoSelectionBar({ visibleAssets, conflictTypes }: PhotoSelectionBarProps) {
  const { t } = useTranslation()
  const { selectedIds, assets, availableTags, isDeleting, deleteSelected, clearSelection, selectMany }
    = usePhotoLibraryStore(
      useShallow(state => ({
        selectedIds: state.selectedIds,
        assets: state.assets,
        availableTags: state.availableTags,
        isDeleting: state.isDeleting,
        deleteSelected: state.deleteSelected,
        clearSelection: state.clearSelection,
        selectMany: state.selectMany,
      })),
    )
  if (selectedIds.length === 0) {
    return null
  }
  const selected = new Set(selectedIds)
  const selectedAssets = (assets ?? []).filter(asset => selected.has(asset.id))
  const canSelectAll = visibleAssets.some(asset => !selected.has(asset.id))

  return (
    <div className="bg-background-secondary border-fill-tertiary sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2">
      <span className="text-text text-sm font-medium">
        {t('photos.library.actions.selected-count', { count: selectedIds.length })}
      </span>
      <span className="flex-1" />
      <PhotoBulkConflictActions selectedIds={selectedIds} conflictTypes={conflictTypes} onResolved={clearSelection} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!canSelectAll}
        onClick={() => selectMany(Array.from(new Set([...selectedIds, ...visibleAssets.map(asset => asset.id)])))}
      >
        {t('photos.library.actions.select-all')}
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={selectedAssets.length === 0}
        onClick={() => Modal.present(PhotoTagEditorModal, { assets: selectedAssets, availableTags })}
      >
        <Tags className="size-3.5" />
        {t('photos.library.actions.edit-tags')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isDeleting}
        onClick={() => void deleteSelected()}
        className="bg-red/16 text-red hover:bg-red/24"
      >
        <Trash2 className="size-3.5" />
        {t('photos.library.actions.delete')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={clearSelection}
        aria-label={t('photos.library.actions.clear-selection')}
      >
        <X className="size-3.5" />
      </Button>
    </div>
  )
}
