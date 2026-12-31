import { Button, FormHelperText, Input, Label } from '@afilmory/ui'
import { startTransition, useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { MainPageLayout, useMainPageLayout } from '~/components/layouts/MainPageLayout'
import { Notice, Panel } from '~/components/ui-kit'
import { useBlock } from '~/hooks/useBlock'
import { getRequestErrorMessage } from '~/lib/errors'

import { useSiteAuthorProfileQuery, useUpdateSiteAuthorProfileMutation } from '../hooks'
import type { SiteAuthorProfile, UpdateSiteAuthorPayload } from '../types'

const siteUserKeys = {
  toastSuccess: 'site.user.toast.success',
  toastError: 'site.user.toast.error',
  toastErrorDescription: 'site.user.toast.error-description',
  loadingError: 'site.user.error.loading',
  blocker: {
    title: 'site.user.blocker.title',
    description: 'site.user.blocker.description',
    confirm: 'site.user.blocker.confirm',
    cancel: 'site.user.blocker.cancel',
  },
  button: {
    saving: 'site.user.button.saving',
    save: 'site.user.button.save',
  },
  panel: {
    title: 'account.author.title',
    description: 'account.author.description',
  },
  email: {
    label: 'account.author.email.label',
    helper: 'account.author.email.helper',
  },
  form: {
    name: {
      label: 'account.author.name.label',
      placeholder: 'site.user.form.name.placeholder',
    },
    display: {
      label: 'site.user.form.display.label',
      placeholder: 'site.user.form.display.placeholder',
    },
    username: {
      label: 'site.user.form.username.label',
      placeholder: 'site.user.form.username.placeholder',
      helper: 'site.user.form.username.helper',
    },
    avatar: {
      label: 'site.user.form.avatar.label',
      placeholder: 'site.user.form.avatar.placeholder',
    },
  },
} as const

type UserFormState = {
  name: string
  displayUsername: string
  username: string
  avatar: string
}

const emptyState: UserFormState = {
  name: '',
  displayUsername: '',
  username: '',
  avatar: '',
}

function toFormState(profile: SiteAuthorProfile): UserFormState {
  return {
    name: profile.name ?? '',
    displayUsername: profile.displayUsername ?? '',
    username: profile.username ?? '',
    avatar: profile.avatar ?? '',
  }
}

function buildPayload(state: UserFormState): UpdateSiteAuthorPayload {
  const normalize = (value: string) => {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }

  return {
    name: state.name.trim(),
    displayUsername: normalize(state.displayUsername),
    username: normalize(state.username),
    avatar: normalize(state.avatar),
  }
}

export function SiteUserProfileForm() {
  const { t } = useTranslation()
  const { data, isLoading, isError, error, refetch, isFetching } = useSiteAuthorProfileQuery()
  const updateMutation = useUpdateSiteAuthorProfileMutation()
  const { setHeaderActionState } = useMainPageLayout()
  const formId = useId()
  const [formState, setFormState] = useState<UserFormState>(emptyState)
  const [initialState, setInitialState] = useState<UserFormState>(emptyState)

  useEffect(() => {
    if (!data) {
      return
    }
    const next = toFormState(data)
    startTransition(() => {
      setFormState(next)
      setInitialState(next)
    })
  }, [data])

  const isDirty = useMemo(() => {
    return (
      formState.name !== initialState.name
      || formState.displayUsername !== initialState.displayUsername
      || formState.username !== initialState.username
      || formState.avatar !== initialState.avatar
    )
  }, [formState, initialState])

  const canSubmit = Boolean(data) && !isLoading && isDirty

  useEffect(() => {
    setHeaderActionState({
      disabled: !canSubmit,
      loading: updateMutation.isPending,
    })

    return () => {
      setHeaderActionState({ disabled: false, loading: false })
    }
  }, [canSubmit, setHeaderActionState, updateMutation.isPending])

  const handleChange = (field: keyof UserFormState) => (value: string) => {
    setFormState(prev => ({
      ...prev,
      [field]: value,
    }))
  }

  const handleSubmit: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault()

    if (!data || !isDirty || updateMutation.isPending) {
      return
    }

    try {
      const payload = buildPayload(formState)
      await updateMutation.mutateAsync(payload)
      setInitialState(formState)
      toast.success(t(siteUserKeys.toastSuccess))
    }
    catch (mutationError) {
      toast.error(t(siteUserKeys.toastError), {
        description: getRequestErrorMessage(mutationError, t(siteUserKeys.toastErrorDescription)),
      })
    }
  }

  const headerActionPortal = (
    <MainPageLayout.Actions>
      <Button
        type="submit"
        form={formId}
        variant="primary"
        size="sm"
        disabled={!canSubmit}
        isLoading={updateMutation.isPending}
        loadingText={t(siteUserKeys.button.saving)}
      >
        {t(siteUserKeys.button.save)}
      </Button>
    </MainPageLayout.Actions>
  )

  useBlock({
    when: isDirty,
    title: t(siteUserKeys.blocker.title),
    description: t(siteUserKeys.blocker.description),
    confirmText: t(siteUserKeys.blocker.confirm),
    cancelText: t(siteUserKeys.blocker.cancel),
  })
  if (isLoading && !data) {
    return (
      <>
        {headerActionPortal}
        <Panel>
          <div className="bg-fill/40 h-5 w-1/4 animate-pulse rounded" />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {['a', 'b', 'c', 'd'].map(key => (
              <div key={key} className="bg-fill/20 h-[62px] animate-pulse rounded-lg" />
            ))}
          </div>
        </Panel>
      </>
    )
  }

  if (isError && !data) {
    return (
      <>
        {headerActionPortal}
        <Notice
          tone="bad"
          title={getRequestErrorMessage(error, t(siteUserKeys.loadingError))}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      </>
    )
  }

  return (
    <>
      {headerActionPortal}
      <Panel title={t(siteUserKeys.panel.title)} description={t(siteUserKeys.panel.description)}>
        <form id={formId} onSubmit={handleSubmit} className="mt-1 grid gap-4 md:grid-cols-2">
          <Field id="user-name" label={t(siteUserKeys.form.name.label)}>
            <Input
              id="user-name"
              value={formState.name}
              onInput={event => handleChange('name')(event.currentTarget.value)}
              placeholder={t(siteUserKeys.form.name.placeholder)}
              required
            />
          </Field>
          <Field id="user-display" label={t(siteUserKeys.form.display.label)}>
            <Input
              id="user-display"
              value={formState.displayUsername}
              onInput={event => handleChange('displayUsername')(event.currentTarget.value)}
              placeholder={t(siteUserKeys.form.display.placeholder)}
            />
          </Field>
          <Field id="user-avatar" label={t(siteUserKeys.form.avatar.label)}>
            <Input
              id="user-avatar"
              type="url"
              value={formState.avatar}
              onInput={event => handleChange('avatar')(event.currentTarget.value)}
              placeholder={t(siteUserKeys.form.avatar.placeholder)}
            />
          </Field>
          <Field id="user-email" label={t(siteUserKeys.email.label)} helper={t(siteUserKeys.email.helper)}>
            <Input id="user-email" type="email" value={data?.email ?? ''} readOnly disabled />
          </Field>
          <Field
            id="user-username"
            label={t(siteUserKeys.form.username.label)}
            helper={t(siteUserKeys.form.username.helper)}
          >
            <Input
              id="user-username"
              value={formState.username}
              onInput={event => handleChange('username')(event.currentTarget.value)}
              placeholder={t(siteUserKeys.form.username.placeholder)}
            />
          </Field>
        </form>
      </Panel>
    </>
  )
}

function Field({
  id,
  label,
  helper,
  children,
}: {
  id: string
  label: string
  helper?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {helper ? <FormHelperText>{helper}</FormHelperText> : null}
    </div>
  )
}
