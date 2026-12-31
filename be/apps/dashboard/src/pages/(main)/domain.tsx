import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { CustomDomainSettings } from '~/modules/site-settings'

export function Component() {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('nav.domain')} description={t('page.domain.description')}>
      <CustomDomainSettings />
    </MainPageLayout>
  )
}
