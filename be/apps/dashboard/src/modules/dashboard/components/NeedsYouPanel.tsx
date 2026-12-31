import { Button } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Notice, Panel } from '~/components/ui-kit'

import type { NeedsYouTone } from '../needs-you'
import { describeNeedsYouRow } from '../needs-you-copy'
import { useHomeFormatters, useNeedsYou } from '../use-home-data'

const ICON_TONE_CLASS: Record<NeedsYouTone, string> = {
  bad: 'bg-red/14 text-red',
  warn: 'bg-orange/14 text-orange',
  info: 'bg-accent/14 text-accent',
  neutral: 'bg-fill text-text',
}

/** Home's first panel: what is waiting on the owner, one action each (board home / spec-status). */
export function NeedsYouPanel() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const format = useHomeFormatters()
  const { rows, more, loading, failed, retry, retrying } = useNeedsYou()

  return (
    <Panel title={t('dashboard.home.needs.title')} className="px-5 py-4">
      {failed ? (
        <Notice
          tone="bad"
          className="mb-2"
          title={t('dashboard.home.needs.error')}
          onRetry={retry}
          retrying={retrying}
        />
      ) : null}

      {rows.length === 0 ? (
        loading ? (
          <NeedsYouSkeleton />
        ) : failed ? null : (
          <p className="text-text-secondary text-sm">{t('dashboard.home.needs.empty')}</p>
        )
      ) : (
        <ul>
          {rows.map((row, index) => {
            const copy = describeNeedsYouRow(row, t, format)
            const Icon = copy.icon
            return (
              <li key={row.id} className="border-fill-tertiary flex items-center gap-3 border-t py-3 first:border-t-0">
                <span
                  className={clsxm('grid size-7 shrink-0 place-items-center rounded-lg', ICON_TONE_CLASS[row.tone])}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-text block truncate text-sm font-medium">{copy.title}</span>
                  {copy.detail ? (
                    <span className="text-text-secondary block truncate text-xs">{copy.detail}</span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  size="sm"
                  flat
                  variant={index === 0 ? 'secondary' : 'ghost'}
                  className="shrink-0"
                  onClick={() => navigate(row.href)}
                >
                  {copy.action}
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {more > 0 ? (
        <p className="text-text-tertiary pt-2 text-xs">
          {t('dashboard.home.needs.more', { count: more, value: format.number(more) })}
        </p>
      ) : null}
    </Panel>
  )
}

function NeedsYouSkeleton() {
  return (
    <ul aria-hidden>
      {['a', 'b'].map(key => (
        <li key={key} className="border-fill-tertiary flex items-center gap-3 border-t py-3 first:border-t-0">
          <span className="bg-fill/30 size-7 animate-pulse rounded-lg" />
          <span className="flex-1 space-y-1.5">
            <span className="bg-fill/30 block h-3.5 w-48 animate-pulse rounded-full" />
            <span className="bg-fill/20 block h-3 w-64 max-w-full animate-pulse rounded-full" />
          </span>
        </li>
      ))}
    </ul>
  )
}
