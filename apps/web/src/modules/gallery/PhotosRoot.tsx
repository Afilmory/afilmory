import { photoLoader } from '@afilmory/data'
import clsx from 'clsx'
import { useAtomValue } from 'jotai'
import { lazy, Suspense } from 'react'

import { useHasActiveFilters } from '~/hooks/useHasActiveFilters'
import { useContextPhotos } from '~/hooks/usePhotoViewer'

import { AfilmoryBadge } from './AfilmoryBadge'
import { useCanvasUrlSync } from './canvas/useCanvasUrlSync'
import { useEffectiveViewMode } from './canvas/useEffectiveViewMode'
import { EmptyGallery } from './EmptyGallery'
import { FilterTitle } from './filters/FilterTitle'
import { MapScale } from './MapScale'
import { OpeningFrame } from './opening/OpeningFrame'
import { PageFooter } from './PageFooter'
import { PageHeader } from './PageHeader'
import { ScaleCapsule } from './ScaleCapsule'
import { homeViewAtom } from './sections/atoms'
import { galleryHasLocations } from './sections/has-locations'
import { SectionedGallery } from './sections/SectionedGallery'
import { useHomeViewUrlSync } from './sections/useHomeViewUrlSync'
import { resolveScale } from './sections/view-state'

const CanvasView = lazy(() => import('./canvas/CanvasView').then(module => ({ default: module.CanvasView })))

export const PhotosRoot = () => {
  useCanvasUrlSync()
  useHomeViewUrlSync()
  const viewMode = useEffectiveViewMode()
  const view = useAtomValue(homeViewAtom)
  const scale = resolveScale(view.scale, galleryHasLocations())
  const photos = useContextPhotos()
  const hasActiveFilters = useHasActiveFilters()

  if (photoLoader.getPhotos().length === 0) {
    return <EmptyGallery />
  }

  if (viewMode === 'canvas') {
    return (
      <>
        <PageHeader />
        {photos.length === 0 && hasActiveFilters ? (
          <FilterTitle />
        ) : (
          <Suspense fallback={null}>
            <CanvasView />
          </Suspense>
        )}
        <AfilmoryBadge />
      </>
    )
  }

  if (scale === 'map') {
    return (
      <>
        <PageHeader />
        <MapScale photos={photos} />
        <ScaleCapsule />
      </>
    )
  }

  return (
    <>
      <PageHeader />

      {hasActiveFilters ? <FilterTitle /> : <OpeningFrame />}

      <div className={clsx('**:select-none!', 'pb-20 lg:pb-24', !hasActiveFilters && 'pt-4')}>
        {/* Re-keyed on every change of scale or layout so the new arrangement racks into focus. */}
        <div key={`${scale}:${view.layout}`} className="animate-rack-focus">
          <SectionedGallery photos={photos} scale={scale} layout={view.layout} />
        </div>
      </div>

      <ScaleCapsule />
      <PageFooter />
      <AfilmoryBadge />
    </>
  )
}
