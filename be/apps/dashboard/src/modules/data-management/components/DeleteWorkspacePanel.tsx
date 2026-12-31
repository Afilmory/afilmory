import { Button, Prompt } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Panel } from '~/components/ui-kit'

import { useDeleteTenantAccountMutation } from '../hooks'

const deleteKeys = {
  promptInitial: {
    title: 'data-management.delete.step1.title',
    description: 'data-management.delete.step1.description',
    confirm: 'data-management.delete.step1.confirm',
    cancel: 'data-management.delete.step1.cancel',
  },
  promptConfirm: {
    title: 'data-management.delete.step2.title',
    description: 'data-management.delete.step2.description',
    confirm: 'data-management.delete.step2.confirm',
    cancel: 'data-management.delete.step2.cancel',
  },
  promptFinal: {
    title: 'data-management.delete.step3.title',
    description: 'data-management.delete.step3.description',
    placeholder: 'data-management.delete.step3.placeholder',
    confirm: 'data-management.delete.step3.confirm',
    cancel: 'data-management.delete.step3.cancel',
    errorTitle: 'data-management.delete.step3.error.title',
    errorDescription: 'data-management.delete.step3.error.description',
  },
} as const satisfies Record<string, Record<string, I18nKeys>>

/** Delete workspace with the existing three confirmations (continue → understand the risk → type DELETE). */
export function DeleteWorkspacePanel() {
  const { t } = useTranslation()
  const deleteTenantMutation = useDeleteTenantAccountMutation()

  const handleDelete = () => {
    if (deleteTenantMutation.isPending) {
      return
    }

    const launchFinalConfirm = () => {
      Prompt.input({
        title: t(deleteKeys.promptFinal.title),
        description: t(deleteKeys.promptFinal.description),
        placeholder: t(deleteKeys.promptFinal.placeholder),
        variant: 'danger',
        onConfirmText: t(deleteKeys.promptFinal.confirm),
        onCancelText: t(deleteKeys.promptFinal.cancel),
        onConfirm: async (value) => {
          if (value.trim().toUpperCase() !== 'DELETE') {
            toast.error(t(deleteKeys.promptFinal.errorTitle), {
              description: t(deleteKeys.promptFinal.errorDescription),
            })
            launchFinalConfirm()
            return
          }
          if (deleteTenantMutation.isPending) {
            return
          }
          await deleteTenantMutation.mutateAsync()
        },
      })
    }

    const confirmIrreversibleStep = () => {
      Prompt.prompt({
        title: t(deleteKeys.promptConfirm.title),
        description: t(deleteKeys.promptConfirm.description),
        variant: 'danger',
        onConfirmText: t(deleteKeys.promptConfirm.confirm),
        onCancelText: t(deleteKeys.promptConfirm.cancel),
        onConfirm: launchFinalConfirm,
      })
    }

    Prompt.prompt({
      title: t(deleteKeys.promptInitial.title),
      description: t(deleteKeys.promptInitial.description),
      variant: 'danger',
      onConfirmText: t(deleteKeys.promptInitial.confirm),
      onCancelText: t(deleteKeys.promptInitial.cancel),
      onConfirm: confirmIrreversibleStep,
    })
  }

  return (
    <Panel
      title={t('account.delete.title')}
      description={t('account.delete.description')}
      actions={(
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="bg-red/16 text-red hover:bg-red/24 dark:hover:bg-red/24"
          isLoading={deleteTenantMutation.isPending}
          loadingText={t('data-management.delete.loading')}
          onClick={handleDelete}
        >
          {t('account.delete.button')}
        </Button>
      )}
    />
  )
}
