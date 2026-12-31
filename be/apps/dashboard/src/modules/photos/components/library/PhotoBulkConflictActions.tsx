import { Button, Prompt } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { getRequestErrorMessage } from '~/lib/errors'

import { useResolvePhotoSyncConflictsMutation } from '../../hooks'
import type { ConflictAction } from '../../photo-status'
import { getBulkConflictActions } from '../../photo-status'
import type { PhotoSyncConflictType } from '../../types'

const LABEL_KEYS = {
  'keep-showing': 'photos.bulk-conflict.keep-showing',
  'remove-from-gallery': 'photos.bulk-conflict.remove-from-gallery',
  'use-new-file': 'photos.bulk-conflict.use-new-file',
  'keep-published': 'photos.bulk-conflict.keep-published',
} as const satisfies Partial<Record<ConflictAction['id'], I18nKeys>>

type PhotoBulkConflictActionsProps = {
  selectedIds: readonly string[]
  /** Conflict type by photo id (photos not in conflict are absent). */
  conflictTypes: ReadonlyMap<string, PhotoSyncConflictType | null>
  onResolved: () => void
}

/** Selection-bar outcomes when every selected photo has the same missing / changed conflict (spec D9, in bulk). */
export function PhotoBulkConflictActions({ selectedIds, conflictTypes, onResolved }: PhotoBulkConflictActionsProps) {
  const { t } = useTranslation()
  const resolveMutation = useResolvePhotoSyncConflictsMutation()
  const actions = getBulkConflictActions(selectedIds.map(id => conflictTypes.get(id)))
  if (actions.length === 0) {
    return null
  }

  const run = async (action: ConflictAction) => {
    const ids = [...selectedIds]
    const { resolved, failed } = await resolveMutation.mutateAsync({ ids, strategy: action.strategy })
    if (resolved.length > 0) {
      toast.success(t('photos.bulk-conflict.done', { count: resolved.length }))
    }
    if (failed.length > 0) {
      toast.error(t('photos.bulk-conflict.failed', { count: failed.length }), {
        description: getRequestErrorMessage(failed[0].error),
      })
    }
    onResolved()
  }

  const handleClick = (action: ConflictAction) => {
    if (!action.confirm) {
      void run(action)
      return
    }
    Prompt.prompt({
      title: t('photos.bulk-conflict.remove-confirm.title', { count: selectedIds.length }),
      description: t('photos.bulk-conflict.remove-confirm.description'),
      variant: 'danger',
      onConfirmText: t('photos.conflict-action.remove-confirm.confirm'),
      onCancelText: t('photos.conflict-action.remove-confirm.cancel'),
      onConfirm: () => run(action),
    })
  }

  return (
    <>
      {actions.map(action => (
        <Button
          key={action.id}
          type="button"
          size="sm"
          variant={action.emphasis === 'primary' ? 'primary' : 'secondary'}
          className={action.emphasis === 'danger' ? 'bg-red/16 text-red hover:bg-red/24' : undefined}
          disabled={resolveMutation.isPending}
          isLoading={resolveMutation.isPending && resolveMutation.variables?.strategy === action.strategy}
          onClick={() => handleClick(action)}
        >
          {t(LABEL_KEYS[action.id as keyof typeof LABEL_KEYS])}
        </Button>
      ))}
    </>
  )
}
