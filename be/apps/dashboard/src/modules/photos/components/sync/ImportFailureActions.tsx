import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'

import { presentBillingUpgradeModal } from '~/modules/billing/upgrade-prompts'

import type { ImportFailure } from './import-job-store'

/** Upgrade / Get more storage for a run refused by a plan limit; nothing otherwise. */
export function ImportFailureActions({ failure }: { failure: ImportFailure }) {
  const { t } = useTranslation()
  const reason = failure.quotaReason
  if (!reason) {
    return null
  }
  return (
    <Button
      type="button"
      variant="primary"
      size="sm"
      onClick={() => presentBillingUpgradeModal(reason === 'storage' ? 'storage' : 'plan')}
    >
      {reason === 'storage' ? t('photos.upload.tray.more-storage') : t('photos.upload.tray.upgrade')}
    </Button>
  )
}
