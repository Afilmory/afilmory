export type ViewerTarget = 'found' | 'filtered-out' | 'missing'

export const FILTER_PARAM_KEYS = ['tags', 'cameras', 'lenses', 'rating', 'tag_mode', 'from', 'to'] as const

/**
 * Decide what the viewer should do with the photo id in the URL.
 * - found: the photo is in the list the viewer pages through
 * - filtered-out: the photo exists but the URL filters hide it
 * - missing: no photo has this id (deleted, or a broken link)
 */
export const resolveViewerTarget = (
  visibleIds: readonly string[],
  allIds: readonly string[],
  id: string,
): ViewerTarget => {
  if (!id) {
    return 'missing'
  }
  if (visibleIds.includes(id)) {
    return 'found'
  }
  return allIds.includes(id) ? 'filtered-out' : 'missing'
}

/** Remove the gallery filter params from a search string, keeping everything else. */
export const stripFilterParams = (search: string) => {
  const params = new URLSearchParams(search)
  for (const key of FILTER_PARAM_KEYS) {
    params.delete(key)
  }
  const next = params.toString()
  return next ? `?${next}` : ''
}
