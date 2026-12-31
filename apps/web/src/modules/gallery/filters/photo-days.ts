import type { PhotoManifest } from '~/types/photo'

import { getPhotoDateMs } from '../dateRangeUtils'

const pad = (n: number) => String(n).padStart(2, '0')

export interface PhotoDays {
  days: Set<string>
  months: Set<string>
  latest: string | null
}

/** The local days (and months) that hold photos, matched the way the date filter matches them. */
export const collectPhotoDays = (photos: readonly PhotoManifest[]): PhotoDays => {
  const days = new Set<string>()
  const months = new Set<string>()
  let latest: string | null = null
  for (const photo of photos) {
    const ms = getPhotoDateMs(photo)
    if (ms === null) {
      continue
    }
    const date = new Date(ms)
    const month = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
    const day = `${month}-${pad(date.getDate())}`
    days.add(day)
    months.add(month)
    if (!latest || day > latest) {
      latest = day
    }
  }
  return { days, months, latest }
}
