import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { ApertureArt } from './ApertureArt'

export const NotFound = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <div className="bg-background text-text flex min-h-dvh flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <ApertureArt variant="lost" className="mb-6" />
      <p className="text-text-tertiary mb-2 font-mono text-xs tracking-[0.3em]">404</p>
      <h1 className="mb-3 text-2xl font-semibold tracking-tight">{t('not-found.title')}</h1>
      <p className="text-text-secondary mb-1 max-w-md text-sm leading-relaxed">{t('not-found.description')}</p>
      <p className="text-text-tertiary mb-8 max-w-md truncate font-mono text-xs">{location.pathname}</p>
      <div className="flex gap-2">
        <Button variant="primary" className="rounded-full px-6" onClick={() => navigate('/')}>
          {t('not-found.home')}
        </Button>
        <Button variant="ghost" className="rounded-full px-6" onClick={() => navigate(-1)}>
          {t('not-found.back')}
        </Button>
      </div>
    </div>
  )
}
