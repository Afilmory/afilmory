import type { StoreApi } from 'zustand'

import type { PhotoUploadState } from './initialState'
import type { FileEntry, PreviewCache } from './types'
import {
  calculateTotalSize,
  collectUnmatchedMovFiles,
  createFileEntries,
  entryFingerprint,
  primePreviewCache,
  revokePreviewUrls,
} from './utils'

export type AddFilesResult = {
  added: number
  skipped: number
}

type StoreShape = PhotoUploadState & PhotoUploadAction
type Setter = StoreApi<StoreShape>['setState']
type Getter = () => StoreShape

export type PhotoUploadDeps = {
  previewCache: PreviewCache
  onClose: () => void
}

export class PhotoUploadActionImpl {
  readonly #set: Setter
  readonly #get: Getter
  readonly #previewCache: PreviewCache
  readonly #onClose: PhotoUploadDeps['onClose']

  constructor(set: Setter, get: Getter, deps: PhotoUploadDeps) {
    this.#set = set
    this.#get = get
    this.#previewCache = deps.previewCache
    this.#onClose = deps.onClose
  }

  removeEntry = (entry: FileEntry): void => {
    const state = this.#get()
    const removedFile = state.files[entry.index]
    const nextFiles = state.files.filter((_, index) => index !== entry.index)
    if (nextFiles.length === state.files.length) {
      return
    }
    if (removedFile) {
      const fingerprint = entryFingerprint(removedFile)
      if (!nextFiles.some(file => entryFingerprint(file) === fingerprint)) {
        revokePreviewUrls(this.#previewCache, [fingerprint])
      }
    }
    this.#setFiles(nextFiles)
  }

  addFiles = (incoming: File[]): AddFilesResult => {
    const state = this.#get()
    const existing = new Set(state.files.map(entryFingerprint))
    const toAdd: File[] = []
    let skipped = 0
    for (const file of incoming) {
      const fingerprint = entryFingerprint(file)
      if (existing.has(fingerprint)) {
        skipped++
        continue
      }
      existing.add(fingerprint)
      toAdd.push(file)
    }
    if (toAdd.length > 0) {
      this.#setFiles([...state.files, ...toAdd])
    }
    return { added: toAdd.length, skipped }
  }

  setSelectedTags = (tags: string[]): void => {
    this.#set({ selectedTags: tags })
  }

  closeModal = (): void => {
    this.cleanup()
    this.#onClose()
  }

  ensurePreviews = (): void => {
    const { files, entries } = this.#get()
    primePreviewCache(files, this.#previewCache)
    let mutated = false
    const nextEntries = entries.map((entry) => {
      const cached = this.#previewCache.get(entry.id) ?? null
      if (cached === entry.previewUrl) {
        return entry
      }
      mutated = true
      return { ...entry, previewUrl: cached }
    })
    if (mutated) {
      this.#set({ entries: nextEntries })
    }
  }

  cleanup = (): void => {
    revokePreviewUrls(this.#previewCache)
  }

  #setFiles = (files: File[]): void => {
    const { unmatched, hasMov } = collectUnmatchedMovFiles(files)
    this.#set({
      files,
      totalSize: calculateTotalSize(files),
      unmatchedMovFiles: unmatched,
      hasMovFile: hasMov,
      entries: createFileEntries(files, this.#previewCache),
    })
    this.ensurePreviews()
  }
}

export type PhotoUploadAction = Pick<PhotoUploadActionImpl, keyof PhotoUploadActionImpl>
