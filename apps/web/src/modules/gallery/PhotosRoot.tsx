import { photoLoader } from '@afilmory/data'
import clsx from 'clsx'
import { useAtomValue } from 'jotai'
import { lazy, Suspense } from 'react'

import { useHasActiveFilters } from '~/hooks/useHasActiveFilters'
import { useContextPhotos } from '~/hooks/usePhotoViewer'

import { ActiveFiltersHero } from './ActiveFiltersHero'
import { AfilmoryBadge } from './AfilmoryBadge'
import { useCanvasUrlSync } from './canvas/useCanvasUrlSync'
import { useEffectiveViewMode } from './canvas/useEffectiveViewMode'
import { EmptyGallery } from './EmptyGallery'
import { OpeningFrame } from './opening/OpeningFrame'
import { PageFooter } from './PageFooter'
import { PageHeader } from './PageHeader'
import { ScaleCapsule } from './ScaleCapsule'
import { homeViewAtom } from './sections/atoms'
import { SectionedGallery } from './sections/SectionedGallery'
import { useHomeViewUrlSync } from './sections/useHomeViewUrlSync'

const CanvasView = lazy(() => import('./canvas/CanvasView').then(module => ({ default: module.CanvasView })))

export const PhotosRoot = () => {
  useCanvasUrlSync()
  useHomeViewUrlSync()
  const viewMode = useEffectiveViewMode()
  const { scale, layout } = useAtomValue(homeViewAtom)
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
          <ActiveFiltersHero />
        ) : (
          <Suspense fallback={null}>
            <CanvasView />
          </Suspense>
        )}
        <AfilmoryBadge />
      </>
    )
  }

  return (
    <>
      <PageHeader />

      {hasActiveFilters ? <ActiveFiltersHero /> : <OpeningFrame />}

      <div className={clsx('**:select-none!', 'pb-20 lg:pb-24', !hasActiveFilters && 'pt-4')}>
        <SectionedGallery photos={photos} scale={scale === 'map' ? 'day' : scale} layout={layout} />
      </div>

      <ScaleCapsule />
      <PageFooter />
      <AfilmoryBadge />
    </>
  )
}
