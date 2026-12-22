import { clsxm } from '@afilmory/utils'
import { useTranslation } from 'react-i18next'

import { injectConfig } from '~/config'

import { canvasFocusRing, canvasGlass } from './canvas/styles'

export const AfilmoryBadge = () => {
  const { t } = useTranslation()

  if (!injectConfig.showBadge) {
    return null
  }

  return (
    <a
      href="https://afilmory.art/?utm_source=gallery_badge"
      target="_blank"
      rel="noopener"
      className={clsxm(
        canvasGlass,
        canvasFocusRing,
        'text-text-secondary hover:text-text mb-safe fixed bottom-5 left-4 z-30 flex h-7 items-center gap-1.5 rounded-full px-3 text-xs transition-colors duration-200',
      )}
    >
      <i className="i-mingcute-camera-2-line size-3.5" aria-hidden="true" />
      {t('gallery.badge')}
    </a>
  )
}
