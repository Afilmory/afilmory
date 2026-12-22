import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import type { ManagedStoragePlanSummary } from '../types'

interface PhotoPackCardProps {
  pack: ManagedStoragePlanSummary
  owned: number
  canBuy: boolean
  isProcessing: boolean
  onBuy: () => void
  onManage?: () => void
  onUpgrade: () => void
}

export function PhotoPackCard({ pack, owned, canBuy, isProcessing, onBuy, onManage, onUpgrade }: PhotoPackCardProps) {
  const { t, i18n } = useTranslation()
  const photos = new Intl.NumberFormat(i18n.language).format(pack.extraPhotos ?? 0)
  const { currency, monthlyPrice } = pack.pricing ?? {}

  return (
    <LinearBorderPanel className="bg-background-secondary h-full p-5">
      <div className="flex h-full flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-text text-lg font-semibold">{t('plan.pack.title')}</h3>
            <p className="text-text-secondary text-sm">{t('plan.pack.description')}</p>
          </div>
          {owned > 0 && (
            <span className="bg-accent/15 text-accent shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
              {t('plan.pack.owned', { total: owned })}
            </span>
          )}
        </div>

        <ul className="space-y-2 text-sm">
          <li className="flex items-center justify-between">
            <span className="text-text-tertiary">{t('plan.quotas.label.libraryItemLimit')}</span>
            <span className="text-text font-medium">
              +
              {t('plan.quotas.unit.photos', { value: photos })}
            </span>
          </li>
          <li className="flex items-center justify-between">
            <span className="text-text-tertiary">{t('plan.quotas.label.storage')}</span>
            <span className="text-text font-medium">
              +
              {formatBytes(pack.capacityBytes ?? 0)}
            </span>
          </li>
          {typeof monthlyPrice === 'number' && (
            <li className="flex items-center justify-between">
              <span className="text-text-tertiary">{t('plan.pack.price')}</span>
              <span className="text-text font-medium">
                {t('photos.storage.managed.price.label', { price: `${currency ?? ''} ${monthlyPrice}`.trim() })}
              </span>
            </li>
          )}
        </ul>

        <div className="mt-auto space-y-2">
          {canBuy ? (
            <div className="flex gap-2">
              <Button type="button" className="flex-1" disabled={isProcessing} onClick={onBuy}>
                {t(owned > 0 ? 'plan.pack.buy-more' : 'plan.pack.buy')}
              </Button>
              {owned > 0 && onManage && (
                <Button type="button" variant="ghost" disabled={isProcessing} onClick={onManage}>
                  {t('photos.storage.managed.actions.manage')}
                </Button>
              )}
            </div>
          ) : (
            <>
              <p className="text-text-tertiary text-xs">{t('plan.pack.requires-pro')}</p>
              <Button type="button" className="w-full" onClick={onUpgrade}>
                {t('plan.pack.upgrade')}
              </Button>
            </>
          )}
        </div>
      </div>
    </LinearBorderPanel>
  )
}
