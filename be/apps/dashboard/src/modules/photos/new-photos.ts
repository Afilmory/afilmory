import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

type NewPhotosState = { photoIds: ReadonlySet<string> }

/** Photos added by an upload or import in this browser session; they carry a "New" badge until reload. */
const newPhotosStore = createStore<NewPhotosState>(() => ({ photoIds: new Set<string>() }))

export function markPhotosNew(photoIds: readonly string[]): void {
  if (photoIds.length === 0) {
    return
  }
  newPhotosStore.setState(state => ({ photoIds: new Set([...state.photoIds, ...photoIds]) }))
}

export function useNewPhotoIds(): ReadonlySet<string> {
  return useStore(newPhotosStore, state => state.photoIds)
}
