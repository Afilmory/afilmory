export type HomeScale = 'day' | 'month' | 'year' | 'map'
export type HomeLayout = 'sheet' | 'masonry'

export interface HomeViewState {
  scale: HomeScale
  layout: HomeLayout
}

export const SCALE_PARAM = 'scale'
export const LAYOUT_PARAM = 'layout'
export const LAYOUT_STORAGE_KEY = 'afilmory:gallery-layout'

export const HOME_SCALES: readonly HomeScale[] = ['day', 'month', 'year', 'map']
export const HOME_LAYOUTS: readonly HomeLayout[] = ['sheet', 'masonry']
export const DEFAULT_HOME_VIEW: HomeViewState = { scale: 'day', layout: 'sheet' }

const isScale = (value: string | null): value is HomeScale =>
  value !== null && (HOME_SCALES as readonly string[]).includes(value)
const isLayout = (value: string | null): value is HomeLayout =>
  value !== null && (HOME_LAYOUTS as readonly string[]).includes(value)

/** URL first, then the layout remembered on this device, then defaults. */
export const parseHomeView = (search: URLSearchParams, storedLayout: string | null): HomeViewState => {
  const scale = search.get(SCALE_PARAM)
  const layout = search.get(LAYOUT_PARAM)
  return {
    scale: isScale(scale) ? scale : DEFAULT_HOME_VIEW.scale,
    layout: isLayout(layout) ? layout : isLayout(storedLayout) ? storedLayout : DEFAULT_HOME_VIEW.layout,
  }
}

export const writeHomeView = (search: URLSearchParams, state: HomeViewState): URLSearchParams => {
  const next = new URLSearchParams(search)
  next.delete(SCALE_PARAM)
  next.delete(LAYOUT_PARAM)
  if (state.scale !== DEFAULT_HOME_VIEW.scale) {
    next.set(SCALE_PARAM, state.scale)
  }
  if (state.layout !== DEFAULT_HOME_VIEW.layout) {
    next.set(LAYOUT_PARAM, state.layout)
  }
  return next
}

/** The map scale only exists when some photo has a location. */
export const resolveScale = (scale: HomeScale, hasLocations: boolean): HomeScale =>
  scale === 'map' && !hasLocations ? 'day' : scale
