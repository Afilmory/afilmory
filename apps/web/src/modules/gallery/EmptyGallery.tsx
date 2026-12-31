import { useTranslation } from 'react-i18next'

import { ApertureArt } from '~/components/common/ApertureArt'
import { siteConfig } from '~/config'

export const EmptyGallery = () => {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-6 text-center">
      <ApertureArt variant="empty" className="mb-6" />
      <p className="text-text-tertiary mb-3 text-sm">{siteConfig.name}</p>
      <h1 className="text-text mb-3 text-2xl font-semibold tracking-tight">{t('gallery.empty.title')}</h1>
      <p className="text-text-secondary max-w-md text-sm leading-relaxed">{t('gallery.empty.description')}</p>
    </div>
  )
}
