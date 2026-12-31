import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { StorageProvidersManager } from '~/modules/storage-providers'

export function Component() {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('nav.storage')} description={t('page.storage.description')}>
      <StorageProvidersManager />
    </MainPageLayout>
  )
}
