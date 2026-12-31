export type HomeScale = 'day' | 'month' | 'year' | 'map'

export interface HomeViewState {
  scale: HomeScale
}

export const SCALE_PARAM = 'scale'

export const HOME_SCALES: readonly HomeScale[] = ['day', 'month', 'year', 'map']
export const DEFAULT_HOME_VIEW: HomeViewState = { scale: 'day' }

const isScale = (value: string | null): value is HomeScale =>
  value !== null && (HOME_SCALES as readonly string[]).includes(value)

export const parseHomeView = (search: URLSearchParams): HomeViewState => {
  const scale = search.get(SCALE_PARAM)
  return { scale: isScale(scale) ? scale : DEFAULT_HOME_VIEW.scale }
}

export const writeHomeView = (search: URLSearchParams, state: HomeViewState): URLSearchParams => {
  const next = new URLSearchParams(search)
  next.delete(SCALE_PARAM)
  if (state.scale !== DEFAULT_HOME_VIEW.scale) {
    next.set(SCALE_PARAM, state.scale)
  }
  return next
}

/** The map scale only exists when some photo has a location. */
export const resolveScale = (scale: HomeScale, hasLocations: boolean): HomeScale =>
  scale === 'map' && !hasLocations ? 'day' : scale
