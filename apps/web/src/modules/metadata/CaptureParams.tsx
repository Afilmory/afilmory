import type { FC } from 'react'
import { useTranslation } from 'react-i18next'

import type { formatExifData } from './formatExifData'

type FormattedExif = NonNullable<ReturnType<typeof formatExifData>>

const splitUnit = (value: string, unit: string) =>
  value.endsWith(unit) ? { value: value.slice(0, -unit.length), unit } : { value, unit: '' }

export const CaptureParams: FC<{ exif: FormattedExif }> = ({ exif }) => {
  const { t } = useTranslation()
  const focal = exif.focalLength ?? exif.focalLength35mm
  const shutter = exif.shutterSpeed ? splitUnit(String(exif.shutterSpeed), 's') : null
  const items = [
    focal ? { value: String(focal), unit: 'mm' } : null,
    exif.aperture ? { value: String(exif.aperture), unit: '' } : null,
    shutter,
    exif.iso ? { value: String(exif.iso), unit: 'ISO' } : null,
  ].filter(Boolean) as { value: string, unit: string }[]
  const equivalent
    = exif.focalLength35mm && exif.focalLength && exif.focalLength35mm !== exif.focalLength
      ? t('exif.focal.equivalent-short', { value: exif.focalLength35mm })
      : null
  const notes = [exif.exposureProgram, exif.meteringMode, exif.whiteBalance, exif.exposureBias, equivalent].filter(
    Boolean,
  )

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-4 gap-1 font-mono tabular-nums">
        {items.map(item => (
          <div key={item.value + item.unit} className="flex min-w-0 items-baseline gap-0.5">
            <span className="text-text truncate text-[17px] leading-6">{item.value}</span>
            {item.unit && <span className="text-text-tertiary text-[11px]">{item.unit}</span>}
          </div>
        ))}
      </div>
      {notes.length > 0 && <p className="text-text-secondary text-xs leading-5">{notes.join(' · ')}</p>}
    </div>
  )
}
