import { Button, LinearBorderContainer } from '@afilmory/ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { buildHomeUrl, getCurrentHostname } from './tenant-utils'

/** Shown instead of the dashboard when the workspace exists but is not active (status `inactive`). */
export const TenantInactiveNotice = () => {
  const { t } = useTranslation()
  const hostname = useMemo(() => getCurrentHostname(), [])
  const homeUrl = useMemo(() => buildHomeUrl(), [])

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col bg-background text-text">
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <LinearBorderContainer>
          <div className="relative w-full max-w-[640px] overflow-hidden border border-white/5">
            <div className="relative p-10 sm:p-12">
              <p className="text-orange mb-3 text-xs font-semibold uppercase tracking-[0.55em]">
                {t('welcome.tenant-inactive.code')}
              </p>
              <h1 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
                {t('welcome.tenant-inactive.title')}
              </h1>
              <p className="text-text-secondary mb-6 text-base leading-relaxed">
                {t('welcome.tenant-inactive.description')}
              </p>

              {hostname && (
                <div className="bg-material-medium/40 border-fill-tertiary mb-6 rounded-lg border px-5 py-4 text-sm">
                  <p className="text-text-secondary">
                    {t('welcome.tenant-missing.request')}
                    <span className="text-text font-medium">{hostname}</span>
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  variant="primary"
                  className="flex-1"
                  onClick={() => window.location.assign('mailto:support@afilmory.com')}
                >
                  {t('welcome.tenant-inactive.contact')}
                </Button>
                <Button variant="ghost" className="flex-1" onClick={() => window.location.assign(homeUrl)}>
                  {t('welcome.tenant-inactive.home')}
                </Button>
              </div>
            </div>
          </div>
        </LinearBorderContainer>
      </div>
    </div>
  )
}
