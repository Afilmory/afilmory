import { Button, Modal } from '@afilmory/ui'
import { ArrowUpRight, Tag, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useShallow } from 'zustand/shallow'

import { SideSheet } from '~/components/ui-kit/SideSheet'
import { parseServerDate } from '~/lib/server-date'

import { usePhotoSyncConflictsQuery } from '../../../hooks'
import { useNewPhotoIds } from '../../../new-photos'
import { getPhotoTags, getTakenAt } from '../../../photo-library-view'
import { derivePhotoBadge } from '../../../photo-status'
import { buildGalleryPhotoUrl, useGalleryUrl } from '../../../use-gallery-url'
import { usePhotoLibraryView } from '../../../use-photo-library-view'
import { usePhotoLibraryStore } from '../photo-library'
import { PhotoBadge } from '../PhotoBadge'
import { PhotoTagEditorModal } from '../PhotoTagEditorModal'
import { formatCamera, formatExposure } from './photo-facts'
import { PhotoConflictNotice } from './PhotoConflictNotice'
import { PhotoTechnicalDetails } from './PhotoTechnicalDetails'

function Fact({ label, children }: { label: string, children: ReactNode }) {
  return (
    <>
      <dt className="text-text-tertiary">{label}</dt>
      <dd className="text-text min-w-0">{children}</dd>
    </>
  )
}

/** Photo sheet (?photo=<asset id>): problem first, photo, title and where it lives, facts, then actions (spec-photo). */
export function PhotoSheet() {
  const { t, i18n } = useTranslation()
  const { openPhotoId, patch } = usePhotoLibraryView()
  const galleryUrl = useGalleryUrl()
  const newPhotoIds = useNewPhotoIds()
  const conflictsQuery = usePhotoSyncConflictsQuery()
  const [showTechnical, setShowTechnical] = useState(false)
  const { assets, availableTags, deleteAsset, isDeleting } = usePhotoLibraryStore(
    useShallow(state => ({
      assets: state.assets,
      availableTags: state.availableTags,
      deleteAsset: state.deleteAsset,
      isDeleting: state.isDeleting,
    })),
  )

  const asset = openPhotoId ? assets?.find(item => item.id === openPhotoId) : undefined
  const close = () => patch({ photo: null })

  // A photo that left the library (deleted, removed by a resolve) closes its sheet.
  useEffect(() => {
    if (openPhotoId && assets && !asset) {
      patch({ photo: null })
    }
  }, [openPhotoId, assets, asset, patch])

  useEffect(() => {
    setShowTechnical(false)
  }, [openPhotoId])

  const conflict = asset ? conflictsQuery.data?.find(item => item.id === asset.id) : undefined
  const manifest = asset?.manifest?.data
  const badge = asset
    ? derivePhotoBadge({
        syncStatus: asset.syncStatus,
        conflictType: conflict?.payload?.type,
        isNew: newPhotoIds.has(asset.photoId),
      })
    : null
  const formatDate = (value: number | string) =>
    parseServerDate(value).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' })
  const takenAt = asset ? getTakenAt(asset) : 0
  const tags = asset ? getPhotoTags(asset) : []
  const camera = formatCamera(manifest)
  const exposure = formatExposure(manifest)
  const previewUrl = manifest?.thumbnailUrl ?? manifest?.originalUrl ?? asset?.publicUrl

  return (
    <SideSheet
      open={Boolean(asset)}
      onClose={close}
      ariaLabel={t('photos.sheet.label')}
      header={badge ? <PhotoBadge kind={badge} withIcon /> : null}
      footer={
        asset ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => Modal.present(PhotoTagEditorModal, { assets: [asset], availableTags })}
            >
              <Tag className="size-3.5" />
              {t('photos.sheet.edit-tags')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={showTechnical}
              onClick={() => setShowTechnical(value => !value)}
            >
              {t('photos.sheet.technical')}
            </Button>
            <span className="flex-1" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              className="text-red hover:bg-red/16"
              onClick={() => void deleteAsset(asset)}
            >
              <Trash2 className="size-3.5" />
              {t('photos.sheet.delete')}
            </Button>
          </div>
        ) : null
      }
    >
      {asset ? (
        <>
          {asset.syncStatus === 'conflict' ? (
            <PhotoConflictNotice asset={asset} conflict={conflict} onRemoved={close} />
          ) : null}
          <div className="bg-fill relative h-[220px] shrink-0 overflow-hidden rounded-lg">
            {previewUrl ? <img src={previewUrl} alt="" className="size-full object-cover" /> : null}
          </div>
          <div>
            <div className="text-text text-base font-semibold break-words">
              {manifest?.title || manifest?.id || asset.photoId}
            </div>
            <div className="text-text-secondary mt-0.5 text-xs">
              {t('photos.sheet.uploaded', { date: formatDate(asset.createdAt) })}
              {takenAt ? ` · ${t('photos.sheet.taken', { date: formatDate(takenAt) })}` : null}
              {' · '}
              <a
                href={buildGalleryPhotoUrl(galleryUrl, asset.photoId)}
                target="_blank"
                rel="noreferrer"
                className="text-accent inline-flex items-center gap-0.5 font-medium hover:underline"
              >
                {t('photos.sheet.on-gallery')}
                <ArrowUpRight className="size-3" />
              </a>
            </div>
          </div>
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-sm">
            <Fact label={t('photos.sheet.facts.tags')}>
              {tags.length > 0 ? (
                tags.join(' · ')
              ) : (
                <span className="text-text-tertiary">{t('photos.sheet.no-tags')}</span>
              )}
            </Fact>
            {camera ? <Fact label={t('photos.sheet.facts.camera')}>{camera}</Fact> : null}
            {exposure ? <Fact label={t('photos.sheet.facts.exposure')}>{exposure}</Fact> : null}
            <Fact label={t('photos.sheet.facts.comments')}>
              <Link
                to={`/comments?photo=${encodeURIComponent(asset.photoId)}`}
                className="text-accent font-medium hover:underline"
              >
                {t('photos.sheet.view-comments')}
              </Link>
            </Fact>
          </dl>
          {showTechnical ? <PhotoTechnicalDetails asset={asset} conflict={conflict} /> : null}
        </>
      ) : null}
    </SideSheet>
  )
}
