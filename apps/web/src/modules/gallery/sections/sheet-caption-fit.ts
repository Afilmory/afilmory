export interface SheetCaptionFit {
  title: boolean
  params: boolean
}

const PARAMS_MIN_WIDTH = 180
const PARAMS_MIN_HEIGHT = 130
const TITLE_MIN_WIDTH = 120
const TITLE_MIN_HEIGHT = 150

/** Which caption lines a contact-sheet cell has room for: none on the dense year sheet, the exposure line first, the title only on large cells. */
export const sheetCaptionFit = (width: number, height: number): SheetCaptionFit => ({
  title: width >= TITLE_MIN_WIDTH && height >= TITLE_MIN_HEIGHT,
  params: width >= PARAMS_MIN_WIDTH && height >= PARAMS_MIN_HEIGHT,
})
