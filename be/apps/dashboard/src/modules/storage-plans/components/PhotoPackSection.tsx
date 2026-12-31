import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'

import { Panel } from '~/components/ui-kit'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import { useManagedStoragePlansQuery } from '../hooks'
import { useStorageCheckout } from '../useStorageCheckout'

/** Shown to Pro workspaces only: for a free one the next step is Pro itself. */
export function PhotoPackSection({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const { data } = useManagedStoragePlansQuery()
  const { activeAction, checkout, creemCustomerId, openPortal } = useStorageCheckout()
  const pack = data?.canBuyPacks ? data.availablePlans.find(plan => plan.extraPhotos) : undefined
  if (!pack) {
    return null
  }

  const owned = data?.activePacks ?? 0
  const { currency, monthlyPrice } = pack.pricing ?? {}
  const price
    = typeof monthlyPrice === 'number'
      ? t('photos.storage.managed.price.label', { price: `${currency?.toUpperCase() ?? ''} ${monthlyPrice}`.trim() })
      : null

  return (
    <Panel
      className={className}
      title={t('plan.pack.title')}
      description={t('plan.pack.summary', {
        photos: new Intl.NumberFormat(i18n.language).format(pack.extraPhotos ?? 0),
        storage: formatBytes(pack.capacityBytes ?? 0),
      })}
      actions={(
        <Button
          type="button"
          size="sm"
          isLoading={activeAction === pack.id}
          disabled={activeAction !== null}
          onClick={() => checkout(pack)}
        >
          {t(owned > 0 ? 'plan.pack.buy-more' : 'plan.pack.buy')}
        </Button>
      )}
    >
      <div className="text-text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span>{t('plan.pack.owned', { total: owned })}</span>
        {price ? <span className="text-text-tertiary">{price}</span> : null}
        {owned > 0 && creemCustomerId ? (
          <Button type="button" variant="text" size="xs" disabled={activeAction !== null} onClick={openPortal}>
            {t('photos.storage.managed.actions.manage')}
          </Button>
        ) : null}
      </div>
    </Panel>
  )
}
