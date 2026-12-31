import type { PhotoManifest } from '../../types/photo'
import { getCaptureTime } from '../gallery/capture-time'

export interface PhotoCaption {
  /** The photo's own title; a camera file name is replaced by its first region or tag, else null */
  title: string | null
  /** "date · place · camera", null when none of them is known */
  primary: string | null
  /** "600mm  f/6.3  1/250s  ISO 1400", null when no parameter is known */
  params: string | null
}

// i18n codes that are not valid BCP 47 tags for Intl.
const INTL_LOCALE_OVERRIDES: Record<string, string> = { jp: 'ja' }

export const toIntlLocale = (language: string) => INTL_LOCALE_OVERRIDES[language] ?? language

const createDateFormatter = (locale: string) => {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }
  try {
    return new Intl.DateTimeFormat(locale, options)
  }
  catch {
    return new Intl.DateTimeFormat('en', options)
  }
}

// The wall-clock day the photo was taken, whatever the viewer's time zone; no date without DateTimeOriginal.
const formatCaptureDate = (photo: PhotoManifest, locale: string): string | null => {
  const time = getCaptureTime(photo)
  if (!time) {
    return null
  }
  return createDateFormatter(locale).format(new Date(Date.UTC(time.year, time.month - 1, time.day)))
}

const trimDecimal = (value: number) => String(Math.round(value * 10) / 10)

const parseNumber = (value: string | number | undefined | null): number | null => {
  if (value === undefined || value === null || value === '') {
    return null
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null
  }
  const fraction = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/.exec(value)
  if (fraction) {
    const denominator = Number(fraction[2])
    return denominator > 0 ? Number(fraction[1]) / denominator : null
  }
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

const formatFocalLength = (photo: PhotoManifest) => {
  const focal = parseNumber(photo.exif?.FocalLength) ?? parseNumber(photo.exif?.FocalLengthIn35mmFormat)
  return focal === null ? null : `${trimDecimal(focal)}mm`
}

const formatAperture = (photo: PhotoManifest) => {
  const aperture = parseNumber(photo.exif?.FNumber)
  return aperture === null ? null : `f/${trimDecimal(aperture)}`
}

const formatShutter = (photo: PhotoManifest) => {
  const seconds = parseNumber(photo.exif?.ExposureTime)
  if (seconds === null) {
    return null
  }
  return seconds < 1 ? `1/${Math.round(1 / seconds)}s` : `${trimDecimal(seconds)}s`
}

const formatIso = (photo: PhotoManifest) => {
  const iso = parseNumber(photo.exif?.ISO)
  return iso === null ? null : `ISO ${Math.round(iso)}`
}

const joinParts = (parts: (string | null | undefined)[], separator: string) => {
  const present = parts.map(part => part?.trim()).filter(Boolean)
  return present.length > 0 ? present.join(separator) : null
}

const normalize = (value: string) => value.toLowerCase().replaceAll(/[\s_-]+/g, '')

// DSC_7132, DSCF0842, IMG_5469, PXL_2024…, _MG_1234, P1010001, 20240101_123456: names cameras and phones give files.
const CAMERA_FILE_NAME = /^(?:dscf?|img|pxl|_?mg|dji|gopr|p\d{3}|r\d{3}|\d{8})[\s_-]?\d+(?:[\s_-]\d+)*$/i

const isFileName = (title: string, id: string) =>
  normalize(title) === normalize(id) || CAMERA_FILE_NAME.test(title.trim())

const captionTitle = (photo: PhotoManifest): string | null => {
  const title = photo.title?.trim()
  if (title && !isFileName(title, photo.id)) {
    return title
  }
  const region = photo.regions?.find(item => item.name?.trim())?.name?.trim()
  return region || photo.tags?.find(tag => tag.trim())?.trim() || null
}

export const formatPhotoCaption = (photo: PhotoManifest, language: string): PhotoCaption => {
  const locale = toIntlLocale(language)
  const place = photo.location?.city || photo.location?.locationName

  return {
    title: captionTitle(photo),
    primary: joinParts([formatCaptureDate(photo, locale), place, photo.exif?.Model], ' · '),
    params: joinParts([formatFocalLength(photo), formatAperture(photo), formatShutter(photo), formatIso(photo)], '  '),
  }
}
