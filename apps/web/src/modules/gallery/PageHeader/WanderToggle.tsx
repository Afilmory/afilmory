import { isPhotoCanvasSupported } from '@afilmory/photo-canvas'
import { clsxm } from '@afilmory/utils'
import { useSetAtom } from 'jotai'
import { useTranslation } from 'react-i18next'

import { gallerySettingAtom } from '~/atoms/app'
import { useMobile } from '~/hooks/useMobile'

import { useEffectiveViewMode } from '../canvas/useEffectiveViewMode'

/** Desktop entry to the wander wall; pressing it again returns to the sections as they were. */
export const WanderToggle = () => {
  const { t } = useTranslation()
  const setSettings = useSetAtom(gallerySettingAtom)
  const viewMode = useEffectiveViewMode()
  const isMobile = useMobile()

  if (isMobile || !isPhotoCanvasSupported()) {
    return null
  }

  const active = viewMode === 'canvas'
  return (
    <button
      type="button"
      aria-pressed={active}
      title={t('gallery.view.wander')}
      onClick={() => setSettings(prev => ({ ...prev, viewMode: active ? 'masonry' : 'canvas' }))}
      className={clsxm(
        'flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors duration-200',
        active ? 'bg-fill-secondary text-text' : 'text-text-secondary hover:text-text',
      )}
    >
      <i className="i-mingcute-artboard-line text-base" aria-hidden="true" />
      {t('gallery.view.wander')}
    </button>
  )
}
