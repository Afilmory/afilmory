import { clsxm } from '@afilmory/utils'
import { useAtom } from 'jotai'
import { useTranslation } from 'react-i18next'

import { homeViewAtom } from './sections/atoms'
import { galleryHasLocations } from './sections/has-locations'
import type { HomeLayout, HomeScale } from './sections/view-state'
import { resolveScale } from './sections/view-state'

const SCALES: {
  scale: HomeScale
  label: 'gallery.scale.day' | 'gallery.scale.month' | 'gallery.scale.year' | 'gallery.scale.map'
}[] = [
  { scale: 'day', label: 'gallery.scale.day' },
  { scale: 'month', label: 'gallery.scale.month' },
  { scale: 'year', label: 'gallery.scale.year' },
  { scale: 'map', label: 'gallery.scale.map' },
]

const LAYOUTS: { layout: HomeLayout, label: 'gallery.layout.sheet' | 'gallery.layout.masonry' }[] = [
  { layout: 'sheet', label: 'gallery.layout.sheet' },
  { layout: 'masonry', label: 'gallery.layout.masonry' },
]

const Segment = ({ active, label, onClick }: { active: boolean, label: string, onClick: () => void }) => (
  <button
    type="button"
    role="radio"
    aria-checked={active}
    onClick={onClick}
    className={clsxm(
      'h-8 min-w-9 rounded-full px-3 text-sm font-medium transition-colors duration-200',
      active ? 'bg-fill-secondary text-text' : 'text-text-secondary hover:text-text',
    )}
  >
    {label}
  </button>
)

/** Floating control at the bottom of the home gallery: how photos are grouped, and how they are laid out. */
export const ScaleCapsule = () => {
  const { t } = useTranslation()
  const [view, setView] = useAtom(homeViewAtom)
  const hasLocations = galleryHasLocations()
  const scale = resolveScale(view.scale, hasLocations)
  const scales = hasLocations ? SCALES : SCALES.filter(item => item.scale !== 'map')

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-100 flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="toolbar"
        aria-label={t('gallery.scale.label')}
        className="bg-material-thick border-fill-tertiary pointer-events-auto flex items-center gap-0.5 rounded-full border p-1 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-2xl"
      >
        <div role="radiogroup" aria-label={t('gallery.scale.label')} className="flex items-center gap-0.5">
          {scales.map(item => (
            <Segment
              key={item.scale}
              active={scale === item.scale}
              label={t(item.label)}
              onClick={() => setView(prev => ({ ...prev, scale: item.scale }))}
            />
          ))}
        </div>
        {scale !== 'map' && (
          <>
            <span aria-hidden className="bg-fill-secondary mx-1 h-4 w-px" />
            <div role="radiogroup" aria-label={t('gallery.layout.label')} className="flex items-center gap-0.5">
              {LAYOUTS.map(item => (
                <Segment
                  key={item.layout}
                  active={view.layout === item.layout}
                  label={t(item.label)}
                  onClick={() => setView(prev => ({ ...prev, layout: item.layout }))}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
