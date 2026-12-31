import { photoLoader } from '@afilmory/data'
import { useScrollViewElement } from '@afilmory/ui'
import clsx from 'clsx'
import { lazy, Suspense, useEffect, useState } from 'react'

import { useHasActiveFilters } from '~/hooks/useHasActiveFilters'
import { useContextPhotos } from '~/hooks/usePhotoViewer'
import { useVisiblePhotosDateRange } from '~/hooks/useVisiblePhotosDateRange'

import { ActiveFiltersHero } from './ActiveFiltersHero'
import { AfilmoryBadge } from './AfilmoryBadge'
import { useCanvasUrlSync } from './canvas/useCanvasUrlSync'
import { useEffectiveViewMode } from './canvas/useEffectiveViewMode'
import { EmptyGallery } from './EmptyGallery'
import { ListView } from './ListView'
import { MasonryView } from './MasonryView'
import { PageFooter } from './PageFooter'
import { PageHeader } from './PageHeader'

const CanvasView = lazy(() => import('./canvas/CanvasView').then(module => ({ default: module.CanvasView })))

export const PhotosRoot = () => {
  useCanvasUrlSync()
  const viewMode = useEffectiveViewMode()
  const [showFloatingActions, setShowFloatingActions] = useState(false)

  const photos = useContextPhotos()
  const { dateRange, handleRender } = useVisiblePhotosDateRange(photos)
  const scrollElement = useScrollViewElement()

  // 监听滚动，控制浮动组件的显示
  useEffect(() => {
    if (!scrollElement) {
      return
    }

    const handleScroll = () => {
      const { scrollTop } = scrollElement
      setShowFloatingActions(scrollTop > 500)
    }

    scrollElement.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      scrollElement.removeEventListener('scroll', handleScroll)
    }
  }, [scrollElement])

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
      <PageHeader
        dateRange={dateRange.formattedRange}
        location={dateRange.location}
        showDateRange={showFloatingActions && !!dateRange.formattedRange}
      />

      {hasActiveFilters && <ActiveFiltersHero />}

      <div className={clsx('p-1 **:select-none! lg:px-0', 'pb-20 lg:pb-24', !hasActiveFilters && 'mt-12')}>
        {viewMode === 'list' ? <ListView photos={photos} /> : <MasonryView photos={photos} onRender={handleRender} />}
      </div>

      <PageFooter />
      <AfilmoryBadge />
    </>
  )
}
