import { Button, ScrollArea } from '@afilmory/ui'
import { Aperture, Film, ImageOff, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '~/components/ui-kit/StatusBadge'

import type { FileEntry } from './types'
import { formatBytes } from './utils'

type UploadFileListProps = {
  entries: Array<FileEntry & { skipReason: 'upload_size' | null }>
  /** The plan's per-file limit, shown on files that will be skipped. */
  limitLabel: string | null
  onRemoveEntry: (entry: FileEntry) => void
}

const RAW_EXTENSIONS = new Set(['raw', 'dng', 'arw', 'cr2', 'nef'])

function pickPlaceholderIcon(name: string) {
  const extension = name.toLowerCase().split('.').pop() ?? ''
  if (extension === 'mov') {
    return Film
  }
  return RAW_EXTENSIONS.has(extension) ? Aperture : ImageOff
}

function EntryThumbnail({ entry }: { entry: FileEntry }) {
  const [failed, setFailed] = useState(false)
  if (entry.previewUrl !== null && !failed) {
    return (
      <img
        src={entry.previewUrl}
        alt=""
        loading="lazy"
        decoding="async"
        className="bg-fill size-10 shrink-0 rounded-md object-cover"
        onError={() => setFailed(true)}
      />
    )
  }
  const Icon = pickPlaceholderIcon(entry.name)
  return (
    <div className="bg-fill text-text-tertiary flex size-10 shrink-0 items-center justify-center rounded-md" aria-hidden="true">
      <Icon className="size-5" strokeWidth={1.5} />
    </div>
  )
}

/** Review list: thumbnail, name, size, Ready or "Over N MB · will be skipped", remove. */
export function UploadFileList({ entries, limitLabel, onRemoveEntry }: UploadFileListProps) {
  const { t } = useTranslation()
  return (
    <ScrollArea rootClassName="max-h-64 -mx-1" viewportClassName="px-1">
      <ul className="divide-separator divide-y">
        {entries.map(entry => (
          <li key={entry.id} className="flex items-center gap-3 py-2.5 text-sm">
            <EntryThumbnail entry={entry} />
            <div className="min-w-0 flex-1">
              <span className="text-text block truncate" title={entry.name}>
                {entry.name}
              </span>
              <span className="text-text-tertiary text-xs">{formatBytes(entry.size)}</span>
            </div>
            {entry.skipReason ? (
              <StatusBadge tone="bad">{t('photos.upload.review.will-skip', { limit: limitLabel ?? '' })}</StatusBadge>
            ) : (
              <span className="text-text-tertiary text-xs">{t('photos.upload.review.ready')}</span>
            )}
            <Button
              type="button"
              size="xs"
              variant="ghost"
              aria-label={t('photos.upload.review.remove', { name: entry.name })}
              onClick={() => onRemoveEntry(entry)}
            >
              <X className="size-3" strokeWidth={2} />
            </Button>
          </li>
        ))}
      </ul>
    </ScrollArea>
  )
}
