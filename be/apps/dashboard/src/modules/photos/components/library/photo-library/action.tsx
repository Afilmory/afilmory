import { Prompt } from '@afilmory/ui'
import { toast } from 'sonner'
import type { StoreApi } from 'zustand'

import { getI18n } from '~/i18n'
import { getRequestErrorMessage } from '~/lib/errors'

import { getDeleteStorageChoice } from '../../../photo-status'
import type { PhotoAssetListItem } from '../../../types'
import { DeleteFromStorageOption } from '../DeleteFromStorageOption'
import type { DeleteAssetOptions } from '../types'
import type { PhotoLibraryState } from './initialState'

type StoreShape = PhotoLibraryState & PhotoLibraryAction
type Setter = StoreApi<StoreShape>['setState']
type Getter = () => StoreShape

export type PhotoLibraryDeps = {
  requestDeleteAssets: (ids: string[], options?: DeleteAssetOptions) => Promise<void>
  refetchAssets: () => void
}

export class PhotoLibraryActionImpl {
  readonly #set: Setter
  readonly #get: Getter
  readonly #deps: PhotoLibraryDeps

  constructor(set: Setter, get: Getter, deps: PhotoLibraryDeps) {
    this.#set = set
    this.#get = get
    this.#deps = deps
  }

  toggleSelect = (id: string): void => {
    this.#set((state) => {
      const next = state.selectedIds.includes(id)
        ? state.selectedIds.filter(item => item !== id)
        : [...state.selectedIds, id]
      return { selectedIds: next }
    })
  }

  clearSelection = (): void => {
    this.#set({ selectedIds: [] })
  }

  selectMany = (ids: string[]): void => {
    this.#set({ selectedIds: ids })
  }

  /** Asks first (storage option per spec D10); resolves true when the photo was deleted. */
  deleteAsset = (asset: PhotoAssetListItem): Promise<boolean> => {
    return this.#presentDeletePrompt([asset])
  }

  deleteSelected = (): Promise<boolean> => {
    const ids = new Set(this.#get().selectedIds)
    const assets = (this.#get().assets ?? []).filter(asset => ids.has(asset.id))
    return this.#presentDeletePrompt(assets)
  }

  refetchAssets = (): void => {
    this.#deps.refetchAssets()
  }

  #presentDeletePrompt = (assets: PhotoAssetListItem[]): Promise<boolean> => {
    if (assets.length === 0) {
      return Promise.resolve(false)
    }
    const { t } = getI18n()
    const choice = getDeleteStorageChoice(assets.map(asset => asset.storageProvider))
    let deleteFromStorage = choice.defaultDeleteFromStorage
    const name = assets[0].manifest?.data?.title || assets[0].manifest?.data?.id || assets[0].photoId

    return new Promise((resolve) => {
      Prompt.prompt({
        title: t('photos.delete.title', { count: assets.length }),
        description:
          assets.length === 1 ? t('photos.delete.description-one', { name }) : t('photos.delete.description-many'),
        variant: 'danger',
        onConfirmText: t('photos.delete.confirm'),
        onCancelText: t('photos.delete.cancel'),
        content: (
          <DeleteFromStorageOption
            kind={choice.kind}
            defaultChecked={choice.defaultDeleteFromStorage}
            onChange={(checked) => {
              deleteFromStorage = checked
            }}
          />
        ),
        onConfirm: () =>
          this.#performDelete(
            assets.map(asset => asset.id),
            { deleteFromStorage: choice.kind === 'own' && deleteFromStorage },
          ).then(resolve),
        onCancel: () => resolve(false),
      })
    })
  }

  #performDelete = async (ids: string[], options: DeleteAssetOptions): Promise<boolean> => {
    const { t } = getI18n()
    this.#set({ isDeleting: true })
    try {
      await this.#deps.requestDeleteAssets(ids, options)
      toast.success(t('photos.delete.toast.success', { count: ids.length }))
      this.#set(state => ({
        selectedIds: state.selectedIds.filter(id => !ids.includes(id)),
      }))
      this.#deps.refetchAssets()
      return true
    }
    catch (error) {
      toast.error(t('photos.delete.toast.error'), { description: getRequestErrorMessage(error) })
      return false
    }
    finally {
      this.#set({ isDeleting: false })
    }
  }
}

export type PhotoLibraryAction = Pick<PhotoLibraryActionImpl, keyof PhotoLibraryActionImpl>
