import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { CustomDomainCard } from '~/modules/site-settings'

export function Component() {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('nav.domain')} description={t('page.domain.description')}>
      <CustomDomainCard />
    </MainPageLayout>
  )
}
