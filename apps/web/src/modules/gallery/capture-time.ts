import type { PhotoManifest } from '../../types/photo'

/** The wall-clock moment a photo was taken, as the camera recorded it (no time zone). */
export interface CaptureTime {
  year: number
  /** 1-12 */
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

// "2026-07-26T05:46:18.730+08:00" or EXIF "2026:07:26 05:46:18"; any offset or zone suffix is ignored.
const CAPTURE_PATTERN = /^\s*(\d{4})[-:](\d{2})[-:](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/

export const parseCaptureTime = (raw: unknown): CaptureTime | null => {
  if (typeof raw !== 'string') {
    return null
  }
  const match = CAPTURE_PATTERN.exec(raw)
  if (!match) {
    return null
  }
  const [year, month, day, hour, minute, second] = match.slice(1).map(part => (part ? Number(part) : 0))
  if (year === 0 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
    return null
  }
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null
  }
  return { year, month, day, hour, minute, second }
}

/**
 * A photo's capture time, from exif.DateTimeOriginal only. The manifest's dateTaken is not used:
 * the builder fills it with a filename date or the build time when the camera recorded none.
 */
export const getCaptureTime = (photo: PhotoManifest): CaptureTime | null =>
  parseCaptureTime(photo.exif?.DateTimeOriginal)

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** `YYYY-MM-DDTHH:mm:ss`, which sorts lexically in capture order. */
export const captureSortKey = (time: CaptureTime) =>
  `${pad(time.year, 4)}-${pad(time.month)}-${pad(time.day)}T${pad(time.hour)}:${pad(time.minute)}:${pad(time.second)}`

/** The capture wall clock read as the viewer's local time; for display and spans, not for absolute instants. */
export const captureLocalMs = (time: CaptureTime) =>
  new Date(time.year, time.month - 1, time.day, time.hour, time.minute, time.second).getTime()

/** Newest first by default; photos without a capture time go last in either order, in their input order. */
export const sortPhotosByCaptureTime = <T extends PhotoManifest>(
  photos: readonly T[],
  order: 'asc' | 'desc' = 'desc',
): T[] => {
  const dated: { photo: T, key: string }[] = []
  const undated: T[] = []
  for (const photo of photos) {
    const time = getCaptureTime(photo)
    if (time) {
      dated.push({ photo, key: captureSortKey(time) })
    }
    else {
      undated.push(photo)
    }
  }
  const direction = order === 'asc' ? 1 : -1
  dated.sort((a, b) => (a.key < b.key ? -direction : a.key > b.key ? direction : 0))
  return [...dated.map(entry => entry.photo), ...undated]
}
