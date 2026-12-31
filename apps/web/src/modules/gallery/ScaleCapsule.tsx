import { clsxm } from '@afilmory/utils'
import { useAtom } from 'jotai'
import { useTranslation } from 'react-i18next'

import { useMobile } from '~/hooks/useMobile'

import { homeViewAtom } from './sections/atoms'
import { galleryHasLocations } from './sections/has-locations'
import type { HomeLayout, HomeScale } from './sections/view-state'
import { resolveScale } from './sections/view-state'

const SCALES: {
  scale: HomeScale
  label: 'gallery.scale.day' | 'gallery.scale.month' | 'gallery.scale.year' | 'gallery.scale.map'
  short: 'gallery.scale.day-short' | 'gallery.scale.month-short' | 'gallery.scale.year-short' | 'gallery.scale.map'
}[] = [
  { scale: 'day', label: 'gallery.scale.day', short: 'gallery.scale.day-short' },
  { scale: 'month', label: 'gallery.scale.month', short: 'gallery.scale.month-short' },
  { scale: 'year', label: 'gallery.scale.year', short: 'gallery.scale.year-short' },
  { scale: 'map', label: 'gallery.scale.map', short: 'gallery.scale.map' },
]

const LAYOUTS: { layout: HomeLayout, label: 'gallery.layout.sheet' | 'gallery.layout.masonry', icon: string }[] = [
  { layout: 'sheet', label: 'gallery.layout.sheet', icon: 'i-mingcute-grid-line' },
  { layout: 'masonry', label: 'gallery.layout.masonry', icon: 'i-mingcute-columns-3-line' },
]

const Segment = ({
  active,
  label,
  compact,
  children,
  onClick,
}: {
  active: boolean
  label: string
  compact: boolean
  children?: React.ReactNode
  onClick: () => void
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={active}
    aria-label={compact ? label : undefined}
    title={compact ? label : undefined}
    onClick={onClick}
    className={clsxm(
      'flex h-8 items-center justify-center rounded-full text-sm font-medium transition-colors duration-200',
      compact ? 'min-w-8 px-2' : 'min-w-9 px-3',
      active ? 'bg-fill-secondary text-text' : 'text-text-secondary hover:text-text',
    )}
  >
    {children ?? label}
  </button>
)

/** Floating control at the bottom of the home gallery: how photos are grouped, and how they are laid out. */
export const ScaleCapsule = () => {
  const { t } = useTranslation()
  const compact = useMobile()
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
              compact={compact}
              onClick={() => setView(prev => ({ ...prev, scale: item.scale }))}
            >
              {compact ? <span aria-hidden="true">{t(item.short)}</span> : undefined}
            </Segment>
          ))}
        </div>
        {scale !== 'map' && (
          <>
            <span aria-hidden className={clsxm('bg-fill-secondary h-4 w-px', compact ? 'mx-0.5' : 'mx-1')} />
            <div role="radiogroup" aria-label={t('gallery.layout.label')} className="flex items-center gap-0.5">
              {LAYOUTS.map(item => (
                <Segment
                  key={item.layout}
                  active={view.layout === item.layout}
                  label={t(item.label)}
                  compact={compact}
                  onClick={() => setView(prev => ({ ...prev, layout: item.layout }))}
                >
                  {compact ? <i className={clsxm(item.icon, 'text-base')} aria-hidden="true" /> : undefined}
                </Segment>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
