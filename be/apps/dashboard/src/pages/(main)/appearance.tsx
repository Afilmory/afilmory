import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { SiteSettingsForm } from '~/modules/site-settings'

export function Component() {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('nav.appearance')} description={t('page.appearance.description')}>
      <SiteSettingsForm />
    </MainPageLayout>
  )
}
