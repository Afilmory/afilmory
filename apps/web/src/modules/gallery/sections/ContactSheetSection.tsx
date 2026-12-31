import { memo } from 'react'

import { MasonryPhotoItem } from '../MasonryPhotoItem'
import type { PhotoSection } from './group-photos'
import type { JustifiedRow } from './justify-rows'

export const SECTION_GAP = 4

export const ContactSheetSection = memo(({ section, rows }: { section: PhotoSection, rows: JustifiedRow[] }) => (
  <div className="flex flex-col" style={{ gap: SECTION_GAP }}>
    {rows.map(row => (
      <div key={row.indices[0]} className="flex" style={{ gap: SECTION_GAP, height: row.height }}>
        {row.indices.map((index) => {
          const photo = section.photos[index]
          const width = photo.aspectRatio * row.height
          return (
            <div key={photo.id} className="shrink-0" style={{ width }}>
              <MasonryPhotoItem data={photo} width={width} />
            </div>
          )
        })}
      </div>
    ))}
  </div>
))
