import type { FileEntry, PreviewCache } from './types'
import { calculateTotalSize, collectUnmatchedMovFiles, createFileEntries } from './utils'

/** Review state: the picked files, their previews and the tags (= folder) chosen before sending. */
export type PhotoUploadState = {
  files: File[]
  totalSize: number
  availableTags: string[]
  selectedTags: string[]
  unmatchedMovFiles: File[]
  hasMovFile: boolean
  entries: FileEntry[]
}

export type CreateInitialPhotoUploadStateParams = {
  files: File[]
  availableTags: string[]
  previewCache: PreviewCache
}

export function createInitialPhotoUploadState({
  files,
  availableTags,
  previewCache,
}: CreateInitialPhotoUploadStateParams): PhotoUploadState {
  const { unmatched, hasMov } = collectUnmatchedMovFiles(files)
  return {
    files,
    totalSize: calculateTotalSize(files),
    availableTags,
    selectedTags: [],
    unmatchedMovFiles: unmatched,
    hasMovFile: hasMov,
    entries: createFileEntries(files, previewCache),
  }
}
