import { Modal } from '@afilmory/ui'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { PhotoAssetListItem, PhotoSyncConflict } from '../../../types'
import { formatBytes } from '../photo-upload/utils'
import { PhotoExifDetailsModal } from '../PhotoExifDetailsModal'

function Row({ label, children }: { label: string, children: ReactNode }) {
  return (
    <>
      <dt className="text-text-tertiary">{label}</dt>
      <dd className="text-text-secondary min-w-0 font-mono text-xs leading-5 break-all">{children}</dd>
    </>
  )
}

/** Storage key, storage, ids and hashes behind "Technical details"; snapshot ETags/hashes only exist for conflicts. */
export function PhotoTechnicalDetails({
  asset,
  conflict,
}: {
  asset: PhotoAssetListItem
  conflict: PhotoSyncConflict | undefined
}) {
  const { t, i18n } = useTranslation()
  const manifest = asset.manifest?.data
  const size = asset.size ?? manifest?.size ?? null
  const storageLabel
    = asset.storageProvider === 'managed'
      ? t('photos.sheet.storage.managed')
      : asset.storageProvider === 'database-only'
        ? t('photos.sheet.storage.database-only')
        : asset.storageProvider
  const record = conflict?.payload?.recordSnapshot
  const storage = conflict?.payload?.storageSnapshot
  const modified = manifest?.lastModified ? new Date(manifest.lastModified) : null

  return (
    <div className="border-separator space-y-3 border-t pt-3.5">
      <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-sm">
        <Row label={t('photos.sheet.tech.storage-key')}>{asset.storageKey}</Row>
        {conflict?.payload?.incomingStorageKey ? (
          <Row label={t('photos.sheet.tech.incoming-key')}>{conflict.payload.incomingStorageKey}</Row>
        ) : null}
        <Row label={t('photos.sheet.tech.storage')}>{storageLabel}</Row>
        <Row label={t('photos.sheet.tech.photo-id')}>{asset.photoId}</Row>
        {size ? <Row label={t('photos.sheet.tech.size')}>{formatBytes(size)}</Row> : null}
        {modified && !Number.isNaN(modified.getTime()) ? (
          <Row label={t('photos.sheet.tech.modified')}>{modified.toLocaleString(i18n.language)}</Row>
        ) : null}
        {manifest?.digest ? <Row label={t('photos.sheet.tech.digest')}>{manifest.digest}</Row> : null}
        {record?.etag ? <Row label={t('photos.sheet.tech.record-etag')}>{record.etag}</Row> : null}
        {storage?.etag ? <Row label={t('photos.sheet.tech.storage-etag')}>{storage.etag}</Row> : null}
        {record?.metadataHash ? <Row label={t('photos.sheet.tech.record-hash')}>{record.metadataHash}</Row> : null}
        {storage?.metadataHash ? <Row label={t('photos.sheet.tech.storage-hash')}>{storage.metadataHash}</Row> : null}
      </dl>
      {manifest ? (
        <button
          type="button"
          className="text-accent text-sm font-medium hover:underline"
          onClick={() => Modal.present(PhotoExifDetailsModal, { manifest })}
        >
          {t('photos.sheet.exif')}
        </button>
      ) : null}
    </div>
  )
}
