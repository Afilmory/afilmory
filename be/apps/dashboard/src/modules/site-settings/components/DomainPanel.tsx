import { Button } from '@afilmory/ui'
import { Copy, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { StatusTone } from '~/components/ui-kit'
import { Notice, Panel, StatusBadge } from '~/components/ui-kit'
import { parseServerDate } from '~/lib/server-date'

import type { DomainStage } from '../domain-stage'
import { canCheckDomain, resolveDomainStage } from '../domain-stage'
import type { TenantDomain } from '../types'

const STAGES = {
  'waiting-dns': { label: 'domain.stage.waiting-dns', tone: 'warn' },
  'issuing-certificate': { label: 'domain.stage.issuing-certificate', tone: 'info' },
  'active': { label: 'domain.stage.active', tone: 'ok' },
  'disabled': { label: 'domain.stage.disabled', tone: 'bad' },
} as const satisfies Record<DomainStage, { label: I18nKeys, tone: StatusTone }>

const NOTICES: Partial<Record<DomainStage, { title: I18nKeys, body: I18nKeys, tone: 'info' | 'warn' }>> = {
  'waiting-dns': { title: 'domain.notice.waiting-dns.title', body: 'domain.notice.waiting-dns.body', tone: 'info' },
  'issuing-certificate': { title: 'domain.notice.issuing.title', body: 'domain.notice.issuing.body', tone: 'info' },
  'disabled': { title: 'domain.notice.disabled.title', body: 'domain.notice.disabled.body', tone: 'warn' },
}

interface DomainPanelProps {
  domain: TenantDomain
  cnameTarget: string
  isChecking: boolean
  isRemoving: boolean
  onCheck: () => void
  onRemove: () => void
}

/** One custom domain: where it is on the way to live, the CNAME to add, and Check now / Remove. */
export function DomainPanel({ domain, cnameTarget, isChecking, isRemoving, onCheck, onRemove }: DomainPanelProps) {
  const { t, i18n } = useTranslation()
  const stage = resolveDomainStage(domain)
  const notice = NOTICES[stage]
  const added = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
    parseServerDate(domain.createdAt),
  )

  return (
    <Panel
      title={domain.domain}
      description={t('domain.added', { date: added })}
      actions={<StatusBadge tone={STAGES[stage].tone}>{t(STAGES[stage].label)}</StatusBadge>}
    >
      {notice ? (
        <Notice tone={notice.tone} title={t(notice.title)} className="mb-3.5">
          {t(notice.body)}
        </Notice>
      ) : null}
      {stage === 'active' ? null : (
        <div className="border-fill-tertiary bg-background rounded-lg border px-4 py-3.5">
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-text-tertiary">{t('settings.domain.dns.type')}</dt>
            <dd className="text-text">CNAME</dd>
            <dt className="text-text-tertiary">{t('settings.domain.dns.name')}</dt>
            <dd>
              <CopyValue value={domain.domain} />
            </dd>
            <dt className="text-text-tertiary">{t('settings.domain.dns.value')}</dt>
            <dd>
              <CopyValue value={cnameTarget} />
            </dd>
            <dt className="text-text-tertiary">{t('settings.domain.dns.ttl')}</dt>
            <dd className="text-text">{t('settings.domain.dns.hint.ttl')}</dd>
          </dl>
        </div>
      )}
      {domain.verificationErrors.length > 0 && stage !== 'active' ? (
        <Notice tone="bad" title={t('settings.domain.provider.errors')} className="mt-3.5">
          <ul className="space-y-1">
            {domain.verificationErrors.map(error => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {canCheckDomain(stage) ? (
          <Button type="button" size="sm" isLoading={isChecking} disabled={isRemoving} onClick={onCheck}>
            <RefreshCw className="size-3.5" />
            {t('domain.actions.check')}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" isLoading={isRemoving} disabled={isChecking} onClick={onRemove}>
          {t('domain.actions.remove')}
        </Button>
      </div>
      {stage === 'active' ? null : <p className="text-text-tertiary mt-2.5 text-xs">{t('domain.steps')}</p>}
    </Panel>
  )
}

function CopyValue({ value }: { value: string }) {
  const { t } = useTranslation()
  return (
    <span className="text-text inline-flex max-w-full items-center gap-1.5 font-mono text-xs">
      <span className="truncate">{value}</span>
      <button
        type="button"
        aria-label={t('settings.domain.actions.copy')}
        className="text-text-tertiary hover:text-text shrink-0 rounded transition-colors"
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => toast.success(t('domain.toast.copied')))
        }}
      >
        <Copy className="size-3" />
      </button>
    </span>
  )
}
