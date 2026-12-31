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
