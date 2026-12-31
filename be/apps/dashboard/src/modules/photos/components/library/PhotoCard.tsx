import { Thumbhash } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PhotoBadge as PhotoBadgeKind } from '../../photo-status'
import type { PhotoAssetListItem } from '../../types'
import { PhotoBadge } from './PhotoBadge'

type PhotoCardProps = {
  asset: PhotoAssetListItem
  badge: PhotoBadgeKind | null
  isSelected: boolean
  /** The sheet is showing this photo. */
  isOpen: boolean
  selectionMode: boolean
  onOpen: (asset: PhotoAssetListItem) => void
  onToggleSelect: (id: string) => void
}

/** Image-first card (spec-photo): badge top-left only for File missing / Changed in storage / New; checkbox top-right on hover. */
export function PhotoCard({ asset, badge, isSelected, isOpen, selectionMode, onOpen, onToggleSelect }: PhotoCardProps) {
  const { t } = useTranslation()
  const manifest = asset.manifest?.data
  const previewUrl = manifest?.thumbnailUrl ?? manifest?.originalUrl ?? asset.publicUrl
  const label = manifest?.title || manifest?.id || asset.photoId

  return (
    <div
      className={clsxm(
        'group bg-fill relative aspect-[5/4] overflow-hidden rounded-lg',
        (isOpen || isSelected) && 'outline-accent outline-2 outline-offset-2',
      )}
    >
      <button
        type="button"
        aria-label={label}
        className="absolute inset-0 size-full focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        onClick={() => (selectionMode ? onToggleSelect(asset.id) : onOpen(asset))}
      >
        {manifest?.thumbHash ? <Thumbhash thumbHash={manifest.thumbHash} className="absolute inset-0" /> : null}
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={label}
            className="absolute inset-0 size-full object-cover"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = 'none'
            }}
          />
        ) : manifest?.thumbHash ? null : (
          <span className="text-text-tertiary absolute inset-0 flex items-center justify-center text-xs">
            {t('photos.card.no-preview')}
          </span>
        )}
      </button>

      {badge ? (
        <span className="pointer-events-none absolute top-2 left-2">
          <PhotoBadge kind={badge} overImage />
        </span>
      ) : null}

      <button
        type="button"
        role="checkbox"
        aria-checked={isSelected}
        aria-label={t('photos.card.select')}
        onClick={() => onToggleSelect(asset.id)}
        className={clsxm(
          'absolute top-2 right-2 flex size-6 items-center justify-center rounded-md border transition-opacity duration-200',
          isSelected
            ? 'border-accent bg-accent text-white opacity-100'
            : 'border-white/70 bg-black/30 text-transparent opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
          selectionMode && 'opacity-100',
        )}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </button>
    </div>
  )
}
