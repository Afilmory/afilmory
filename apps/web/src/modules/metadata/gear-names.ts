const CORPORATE_SUFFIX
  = /\s+(?:corporation|corp\.?|co\.?,?\s*ltd\.?|ltd\.?|inc\.?|imaging|optical|electronics|digital solutions)\b.*$/i

const brandOf = (make: string) => make.replace(CORPORATE_SUFFIX, '').trim()

const startsWithWord = (text: string, word: string) =>
  text.toLowerCase() === word.toLowerCase() || text.toLowerCase().startsWith(`${word.toLowerCase()} `)

/** "NIKON CORPORATION" + "NIKON Z f" → "NIKON Z f"; "FUJIFILM" + "X-T5" → "FUJIFILM X-T5"; Apple models stand alone. */
export const displayCamera = (make: string | undefined | null, model: string | undefined | null): string | null => {
  const name = model?.trim()
  if (!name) {
    return null
  }
  const brand = make ? brandOf(make) : ''
  if (!brand || startsWithWord(name, brand) || brand.toLowerCase() === 'apple') {
    return name
  }
  return `${brand} ${name}`
}

/** A lens model with its make in front, unless the model already names it. */
export const displayLens = (make: string | undefined | null, model: string | undefined | null): string | null => {
  const name = model?.trim()
  if (!name) {
    return null
  }
  const brand = make ? brandOf(make) : ''
  if (!brand || startsWithWord(name, brand) || brand.toLowerCase() === 'apple') {
    return name
  }
  return `${brand} ${name}`
}
