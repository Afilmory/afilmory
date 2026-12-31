import { Button } from '@afilmory/ui'
import { FolderInput } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useAuthUserValue } from '~/atoms/auth'
import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { useCanReadBilling } from '~/modules/auth/hooks/useWorkspaceRole'
import { PhotoUploadButton } from '~/modules/photos/components/library/PhotoUploadButton'

import { useDashboardOverviewQuery } from '../hooks'
import { useHomeFormatters } from '../use-home-data'
import { JustPublishedPanel } from './JustPublishedPanel'
import { LibraryPanel } from './LibraryPanel'
import { NeedsYouPanel } from './NeedsYouPanel'
import { PlanPanel } from './PlanPanel'

/** Home has no tag list loaded; the Review modal still derives tags from folders. */
const EMPTY_TAGS: string[] = []

function greetingKey(hour: number) {
  if (hour < 12) {
    return 'dashboard.home.greeting.morning' as const
  }
  if (hour < 18) {
    return 'dashboard.home.greeting.afternoon' as const
  }
  return 'dashboard.home.greeting.evening' as const
}

/** / — Needs you, Just published, Library and Plan (board home). */
export function HomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useAuthUserValue()
  const format = useHomeFormatters()
  const overviewQuery = useDashboardOverviewQuery()
  const totalPhotos = overviewQuery.data?.stats.totalPhotos
  // Plan & usage is the owner's; admins see Library alone.
  const showPlan = useCanReadBilling()

  const greeting = t(greetingKey(new Date().getHours()), { name: user?.name || user?.email || '' })
  const description
    = totalPhotos === undefined
      ? greeting
      : `${greeting} ${t('dashboard.home.gallery-count', { count: totalPhotos, value: format.number(totalPhotos) })}`

  return (
    <MainPageLayout
      title={t('dashboard.home.title')}
      description={description}
      actions={(
        <>
          <Button type="button" variant="secondary" size="sm" flat onClick={() => navigate('/photos?sheet=import')}>
            <FolderInput className="mr-1.5 size-3.5" />
            {t('dashboard.home.actions.import')}
          </Button>
          <PhotoUploadButton availableTags={EMPTY_TAGS} />
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <NeedsYouPanel />
        <JustPublishedPanel />
        <div className={showPlan ? 'grid gap-4 md:grid-cols-2' : 'grid gap-4'}>
          <LibraryPanel />
          {showPlan ? <PlanPanel /> : null}
        </div>
      </div>
    </MainPageLayout>
  )
}
