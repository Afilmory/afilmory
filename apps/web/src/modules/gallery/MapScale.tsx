import { lazy, Suspense } from 'react'

import type { PhotoManifest } from '~/types/photo'

const MapSection = lazy(() => import('~/modules/map/MapSection').then(module => ({ default: module.MapSection })))

/** The ∞ scale: the current set of photos on a map, inside the home page. */
export const MapScale = ({ photos }: { photos: PhotoManifest[] }) => (
  <div className="relative h-svh w-full">
    <Suspense fallback={null}>
      <MapSection photos={photos} embedded />
    </Suspense>
  </div>
)
