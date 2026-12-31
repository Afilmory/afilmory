import { atom } from 'jotai'

/** Title of the section under the header while scrolling the home gallery; null near the top. */
export const currentSectionTitleAtom = atom<string | null>(null)
