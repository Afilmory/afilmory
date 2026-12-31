import { Button } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export type NoticeTone = 'warn' | 'bad' | 'info'

const NOTICE_TONE_CLASS: Record<NoticeTone, string> = {
  warn: 'border-orange/35 bg-orange/8',
  bad: 'border-red/35 bg-red/8',
  info: 'border-accent/35 bg-accent/8',
}

type NoticeProps = {
  tone?: NoticeTone
  title?: ReactNode
  actions?: ReactNode
  /** Error variant: renders a "Try again" button that calls this. */
  onRetry?: () => void
  retrying?: boolean
  className?: string
  children?: ReactNode
}

/** Tinted message box (warn / bad / info) with title, detail and actions; pass onRetry for the error state shown where content failed to load. */
export function Notice({ tone = 'warn', title, actions, onRetry, retrying, className, children }: NoticeProps) {
  const { t } = useTranslation()
  const hasActions = Boolean(actions || onRetry)
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={clsxm('rounded-lg border px-3.5 py-3', NOTICE_TONE_CLASS[tone], className)}
    >
      {title ? <div className="text-text text-sm font-medium">{title}</div> : null}
      {children ? <div className={clsxm('text-text-secondary text-xs', title ? 'mt-1' : null)}>{children}</div> : null}
      {hasActions ? (
        <div className={clsxm('flex flex-wrap items-center gap-2', title || children ? 'mt-3' : null)}>
          {actions}
          {onRetry ? (
            <Button type="button" variant="secondary" size="sm" isLoading={retrying} onClick={onRetry}>
              <RefreshCw className="size-3.5" />
              {t('ui-kit.notice.try-again')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
