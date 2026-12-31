import { atom } from 'jotai'

import type { HomeViewState } from './view-state'
import { DEFAULT_HOME_VIEW } from './view-state'

export const homeViewAtom = atom<HomeViewState>(DEFAULT_HOME_VIEW)
