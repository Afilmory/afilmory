import { Button, Prompt } from '@afilmory/ui'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Notice } from '~/components/ui-kit/Notice'
import { getRequestErrorMessage } from '~/lib/errors'

import { useResolvePhotoSyncConflictMutation } from '../../../hooks'
import type { ConflictAction } from '../../../photo-status'
import { getConflictActions } from '../../../photo-status'
import type { PhotoAssetListItem, PhotoSyncConflict } from '../../../types'
import { basename } from './photo-facts'

const PLAIN_LABEL_KEYS = {
  'keep-showing': 'photos.conflict-action.keep-showing',
  'remove-from-gallery': 'photos.conflict-action.remove-from-gallery',
  'use-new-file': 'photos.conflict-action.use-new-file',
  'keep-published': 'photos.conflict-action.keep-published',
} as const satisfies Partial<Record<ConflictAction['id'], I18nKeys>>

const ACTION_CLASS: Record<ConflictAction['emphasis'], string> = {
  primary: '',
  secondary: '',
  danger: 'bg-red/16 text-red hover:bg-red/24',
}

type PhotoConflictNoticeProps = {
  asset: PhotoAssetListItem
  conflict: PhotoSyncConflict | undefined
  /** Called after the photo left the gallery. */
  onRemoved: () => void
}

/** The sheet's problem notice: what happened in the owner's words and the two outcomes (spec D9). */
export function PhotoConflictNotice({ asset, conflict, onRemoved }: PhotoConflictNoticeProps) {
  const { t } = useTranslation()
  const resolveMutation = useResolvePhotoSyncConflictMutation()
  const [runningId, setRunningId] = useState<ConflictAction['id'] | null>(null)
  const type = conflict?.payload?.type ?? null
  const key = asset.storageKey
  const incoming = conflict?.payload?.incomingStorageKey ?? null
  const name = asset.manifest?.data?.title || basename(key)

  const copy = (() => {
    switch (type) {
      case 'missing-in-storage': {
        return {
          title: t('photos.conflict-notice.missing.title'),
          detail: t('photos.conflict-notice.missing.detail', { key }),
        }
      }
      case 'metadata-mismatch': {
        return {
          title: t('photos.conflict-notice.changed.title'),
          detail: t('photos.conflict-notice.changed.detail', { key }),
        }
      }
      case 'photo-id-conflict': {
        return {
          title: t('photos.conflict-notice.duplicate.title'),
          detail: t('photos.conflict-notice.duplicate.detail', { key, incoming: incoming ?? '—' }),
        }
      }
      default: {
        return { title: t('photos.conflict-notice.unknown.title'), detail: t('photos.conflict-notice.unknown.detail') }
      }
    }
  })()

  const labelOf = (action: ConflictAction) => {
    switch (action.id) {
      case 'use-incoming-file': {
        return t('photos.conflict-action.use-incoming-file', { name: basename(incoming ?? '') })
      }
      case 'keep-current-file': {
        return t('photos.conflict-action.keep-current-file', { name: basename(key) })
      }
      default: {
        return t(PLAIN_LABEL_KEYS[action.id])
      }
    }
  }

  const run = async (action: ConflictAction) => {
    if (!conflict) {
      return
    }
    setRunningId(action.id)
    try {
      const result = await resolveMutation.mutateAsync({ id: conflict.id, strategy: action.strategy })
      if (action.id === 'remove-from-gallery') {
        if (result.type === 'delete') {
          toast.success(t('photos.conflict-action.done.removed'))
          onRemoved()
        }
        else {
          toast.success(t('photos.conflict-action.done.file-back'))
        }
      }
      else if (action.id === 'keep-showing') {
        toast.success(t('photos.conflict-action.done.kept'))
      }
      else if (action.strategy === 'prefer-storage') {
        toast.success(t('photos.conflict-action.done.new-file'))
      }
      else {
        toast.success(t('photos.conflict-action.done.published'))
      }
    }
    catch (error) {
      toast.error(t('photos.conflict-action.error'), { description: getRequestErrorMessage(error) })
    }
    finally {
      setRunningId(null)
    }
  }

  const handleClick = (action: ConflictAction) => {
    if (!action.confirm) {
      void run(action)
      return
    }
    Prompt.prompt({
      title: t('photos.conflict-action.remove-confirm.title', { name }),
      description: t('photos.conflict-action.remove-confirm.description'),
      variant: 'danger',
      onConfirmText: t('photos.conflict-action.remove-confirm.confirm'),
      onCancelText: t('photos.conflict-action.remove-confirm.cancel'),
      onConfirm: () => run(action),
    })
  }

  const actions = conflict ? getConflictActions(type) : []
  return (
    <Notice
      tone="warn"
      title={copy.title}
      actions={
        actions.length > 0
          ? actions.map(action => (
              <Button
                key={action.id}
                type="button"
                size="sm"
                variant={
                  action.emphasis === 'primary' ? 'primary' : action.emphasis === 'secondary' ? 'secondary' : 'ghost'
                }
                className={ACTION_CLASS[action.emphasis]}
                disabled={runningId !== null}
                isLoading={runningId === action.id}
                onClick={() => handleClick(action)}
              >
                {labelOf(action)}
              </Button>
            ))
          : undefined
      }
    >
      <span className="break-all">{copy.detail}</span>
    </Notice>
  )
}
