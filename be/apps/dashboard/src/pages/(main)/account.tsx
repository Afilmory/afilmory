import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { SocialConnectionSettings } from '~/modules/auth/components/SocialConnectionSettings'
import { DeleteWorkspacePanel } from '~/modules/data-management'
import { SiteUserProfileForm } from '~/modules/site-settings'

export function Component() {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('nav.account')} description={t('page.account.description')}>
      <div className="flex flex-col gap-4">
        <SiteUserProfileForm />
        <SocialConnectionSettings />
        <DeleteWorkspacePanel />
      </div>
    </MainPageLayout>
  )
}
