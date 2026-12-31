import { Button } from '@afilmory/ui'
import { ArrowUpRight, Check, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Notice } from '~/components/ui-kit/Notice'
import { StatusBadge } from '~/components/ui-kit/StatusBadge'
import { presentBillingUpgradeModal } from '~/modules/billing/upgrade-prompts'

import { buildGalleryPhotoUrl, useGalleryUrl } from '../../use-gallery-url'
import type { UploadJob } from '../library/photo-upload/upload-job-store'
import {
  cancelPhotoUpload,
  dismissPhotoUpload,
  retryPhotoUpload,
  toggleUploadTrayCollapsed,
} from '../library/photo-upload/upload-job-store'
import type { SkippedUploadFile, UploadQuotaReason } from '../library/photo-upload/upload-tray-state'
import { deriveUploadTrayView } from '../library/photo-upload/upload-tray-state'
import { formatBytes } from '../library/photo-upload/utils'
import { TrayCard, TrayProgress } from './TrayCard'

const REASON_KEYS = {
  upload_size: 'photos.upload.tray.reason.upload_size',
  sync_object_size: 'photos.upload.tray.reason.sync_object_size',
  monthly_process: 'photos.upload.tray.reason.monthly_process',
  library_items: 'photos.upload.tray.reason.library_items',
  storage: 'photos.upload.tray.reason.storage',
} as const satisfies Record<UploadQuotaReason, I18nKeys>

function SkippedNotice({ skipped, job }: { skipped: SkippedUploadFile[], job: UploadJob }) {
  const { t } = useTranslation()
  if (skipped.length === 0) {
    return null
  }
  const limit = job.input.maxUploadSizeMb === null ? '' : formatBytes(job.input.maxUploadSizeMb * 1024 * 1024)
  return (
    <Notice
      tone="bad"
      className="mt-3 px-2.5 py-2"
      title={t('photos.upload.tray.skipped-count', { count: skipped.length })}
    >
      <ul className="space-y-0.5">
        {skipped.map((file, index) => (
          // Two folders can hold files with the same name; the position keeps the key unique.
          <li key={`${index}:${file.name}`}>
            {job.input.planName
              ? t('photos.upload.tray.skipped-size', {
                  name: file.name,
                  size: formatBytes(file.size),
                  plan: job.input.planName,
                  limit,
                })
              : t('photos.upload.tray.skipped-size-generic', { name: file.name, size: formatBytes(file.size), limit })}
          </li>
        ))}
      </ul>
    </Notice>
  )
}

/** Upload in the tray: sending → processing → done / done with skips / failed (spec-tray, D7, D8). */
export function UploadTrayCard({ job }: { job: UploadJob }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const galleryUrl = useGalleryUrl()
  const view = deriveUploadTrayView(job)

  if (view.kind === 'sending' || view.kind === 'processing') {
    const title
      = view.kind === 'sending'
        ? t('photos.upload.tray.sending', { count: view.total })
        : t('photos.upload.tray.processing', { count: view.total })
    return (
      <TrayCard
        title={job.collapsed ? t('photos.upload.tray.progress', { done: view.done, total: view.total }) : title}
        icon={job.collapsed ? <Upload className="text-text-secondary size-3.5" /> : null}
        collapsed={job.collapsed}
        onToggleCollapsed={toggleUploadTrayCollapsed}
      >
        <p className="text-text-secondary mt-1 mb-2.5 text-xs">
          {view.kind === 'sending'
            ? t('photos.upload.tray.sending-caption', { done: view.done, total: view.total })
            : t('photos.upload.tray.processing-caption', { done: view.done, total: view.total })}
        </p>
        <TrayProgress value={view.progress} />
        <SkippedNotice skipped={job.skipped} job={job} />
        <div className="mt-2 flex justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={cancelPhotoUpload}>
            {t('photos.upload.tray.cancel')}
          </Button>
        </div>
      </TrayCard>
    )
  }

  if (view.kind === 'failed') {
    const reason = view.quotaReason
    return (
      <TrayCard
        title={t('photos.upload.tray.stopped')}
        icon={<StatusBadge tone="bad">{t('photos.upload.tray.failed')}</StatusBadge>}
        onDismiss={dismissPhotoUpload}
      >
        <p className="text-text-secondary mt-1.5 text-xs break-words">
          {reason ? t(REASON_KEYS[reason]) : view.message}
        </p>
        <SkippedNotice skipped={view.skipped} job={job} />
        <div className="mt-3 flex gap-2">
          {reason ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => presentBillingUpgradeModal(reason === 'storage' ? 'storage' : 'plan')}
            >
              {reason === 'storage' ? t('photos.upload.tray.more-storage') : t('photos.upload.tray.upgrade')}
            </Button>
          ) : null}
          <Button type="button" variant={reason ? 'ghost' : 'secondary'} size="sm" onClick={retryPhotoUpload}>
            {t('photos.upload.tray.retry')}
          </Button>
        </div>
      </TrayCard>
    )
  }

  const thumbnails = view.inserted.filter(photo => photo.thumbnailUrl).slice(0, 5)
  const title
    = view.kind === 'done-with-skips'
      ? t('photos.upload.tray.done-partial', { live: view.live, total: view.total })
      : view.live > 0
        ? t('photos.upload.tray.done', { count: view.live })
        : t('photos.upload.tray.done-none')
  const viewUrl = view.inserted.length === 1 ? buildGalleryPhotoUrl(galleryUrl, view.inserted[0].photoId) : galleryUrl

  return (
    <TrayCard
      title={title}
      icon={
        view.live > 0 ? (
          <StatusBadge tone="ok" icon={<Check className="size-3" />}>
            {t('photos.upload.tray.live')}
          </StatusBadge>
        ) : null
      }
      onDismiss={dismissPhotoUpload}
    >
      {thumbnails.length > 0 ? (
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {thumbnails.map(photo => (
            <div key={photo.photoId} className="bg-fill h-12 overflow-hidden rounded-md">
              <img src={photo.thumbnailUrl ?? undefined} alt="" className="size-full object-cover" />
            </div>
          ))}
        </div>
      ) : null}
      <SkippedNotice skipped={view.skipped} job={job} />
      {view.live > 0 ? (
        <div className="mt-3 flex gap-2">
          <Button asChild variant="primary" size="sm">
            <a href={viewUrl} target="_blank" rel="noreferrer">
              <ArrowUpRight className="size-3.5" />
              {t('photos.upload.tray.view-gallery')}
            </a>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              dismissPhotoUpload()
              navigate('/photos')
            }}
          >
            {t('photos.upload.tray.show-in-photos')}
          </Button>
        </div>
      ) : null}
    </TrayCard>
  )
}
