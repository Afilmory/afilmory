import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ApertureArt } from '~/components/common/ApertureArt'

export const PhotoGone = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <div className="bg-background text-text fixed inset-0 z-9999 flex items-center justify-center px-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <ApertureArt variant="gone" className="mb-6" />
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">{t('photo.gone.title')}</h1>
        <p className="text-text-secondary mb-8 text-sm leading-relaxed">{t('photo.gone.description')}</p>
        <Button variant="primary" className="rounded-full px-6" onClick={() => navigate('/', { replace: true })}>
          {t('photo.gone.action')}
        </Button>
      </div>
    </div>
  )
}
