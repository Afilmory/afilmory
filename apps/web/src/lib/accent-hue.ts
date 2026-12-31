export interface Rgb {
  r: number
  g: number
  b: number
}

const parseHex = (hex: string): Rgb | null => {
  const match = /^#?([\da-f]{6})$/i.exec(hex.trim())
  if (!match) {
    return null
  }
  const value = Number.parseInt(match[1], 16)
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 }
}

export const hueOf = ({ r, g, b }: Rgb) => {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  if (delta === 0) {
    return 0
  }
  let hue: number
  if (max === r) {
    hue = ((g - b) / delta) % 6
  }
  else if (max === g) {
    hue = (b - r) / delta + 2
  }
  else {
    hue = (r - g) / delta + 4
  }
  return (hue * 60 + 360) % 360
}

const saturationOf = ({ r, g, b }: Rgb) => {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const lightness = (max + min) / 2
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1))
}

/**
 * A photo's colour is used as the accent only when it reads as a colour and is not red, orange or yellow
 * (hue 0°–75°): those belong to camera brands and to warnings. Otherwise the site accent stays.
 */
export const photoAccentOrNull = (hex: string | null | undefined): string | null => {
  const rgb = hex ? parseHex(hex) : null
  if (!rgb || saturationOf(rgb) < 0.12) {
    return null
  }
  const hue = hueOf(rgb)
  return hue <= 75 ? null : hex!
}

/** The dark page background accent text sits on. */
export const TEXT_BACKGROUND = '#1c1c1e'
const TEXT_CONTRAST = 4.5

const channel = (value: number) => {
  const x = value / 255
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}
const luminanceOf = ({ r, g, b }: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
const toHex = ({ r, g, b }: Rgb) =>
  `#${[r, g, b]
    .map(v =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'))
    .join('')}`

/** WCAG contrast ratio of two hex colours; 1 when either does not parse. */
export const contrastOn = (hex: string, background: string = TEXT_BACKGROUND) => {
  const a = parseHex(hex)
  const b = parseHex(background)
  if (!a || !b) {
    return 1
  }
  const [hi, lo] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Lighten an accent toward white until text in it reaches 4.5:1 on the dark background. */
export const liftForText = (hex: string, background: string = TEXT_BACKGROUND): string => {
  const rgb = parseHex(hex)
  if (!rgb || contrastOn(hex, background) >= TEXT_CONTRAST) {
    return hex
  }
  for (let step = 1; step <= 100; step++) {
    const t = step / 100
    const candidate = toHex({
      r: rgb.r + (255 - rgb.r) * t,
      g: rgb.g + (255 - rgb.g) * t,
      b: rgb.b + (255 - rgb.b) * t,
    })
    if (contrastOn(candidate, background) >= TEXT_CONTRAST) {
      return candidate
    }
  }
  return '#ffffff'
}

/** The photo accent as it is used on the page: gated by hue, then lifted so text in it reads. */
export const photoTextAccentOrNull = (hex: string | null | undefined): string | null => {
  const accent = photoAccentOrNull(hex)
  return accent ? liftForText(accent) : null
}
