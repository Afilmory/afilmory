import { useScrollViewElement } from '@afilmory/ui'
import { memo, useEffect, useMemo, useState } from 'react'

import type { PhotoSection } from './group-photos'
import type { JustifiedRow } from './justify-rows'
import { subscribeGalleryScroll, viewportBand } from './scroll-viewport'
import { SECTION_GAP } from './section-layout'
import { SheetPhotoItem } from './SheetPhotoItem'
import type { RowRange } from './visible-rows'
import { visibleRowRange } from './visible-rows'

/** Rows within this many screens above and below the viewport stay rendered. */
const OVERSCAN_SCREENS = 1.5

/** Window a block of rows: only the rows near the viewport are rendered, the rest is empty space of the same height. */
const useVisibleRows = (element: HTMLElement | null, rows: JustifiedRow[]) => {
  const scrollElement = useScrollViewElement()
  const heights = useMemo(() => rows.map(row => row.height), [rows])
  const [range, setRange] = useState<RowRange>(() => visibleRowRange(heights, SECTION_GAP, 0, 0, 0))

  useEffect(() => {
    if (!element) {
      return
    }
    const update = () => {
      const band = viewportBand(scrollElement)
      const top = element.getBoundingClientRect().top
      const next = visibleRowRange(
        heights,
        SECTION_GAP,
        band.top - top,
        band.bottom - top,
        (band.bottom - band.top) * OVERSCAN_SCREENS,
      )
      setRange(prev =>
        prev.start === next.start && prev.end === next.end && prev.totalHeight === next.totalHeight ? prev : next)
    }
    update()
    return subscribeGalleryScroll(scrollElement, update)
  }, [element, heights, scrollElement])

  return range
}

export const ContactSheetSection = memo(({ section, rows }: { section: PhotoSection, rows: JustifiedRow[] }) => {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const range = useVisibleRows(element, rows)

  return (
    <div ref={setElement} style={{ height: range.totalHeight, paddingTop: range.offsetTop }}>
      <div className="flex flex-col" style={{ gap: SECTION_GAP }}>
        {rows.slice(range.start, range.end).map(row => (
          <div key={row.indices[0]} className="flex" style={{ gap: SECTION_GAP, height: row.height }}>
            {row.indices.map((index) => {
              const photo = section.photos[index]
              const width = photo.aspectRatio * row.height
              return (
                <div key={photo.id} className="shrink-0" style={{ width }}>
                  <SheetPhotoItem data={photo} width={width} height={row.height} />
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
})
