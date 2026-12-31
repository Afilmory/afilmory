import { Button } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** One background task in the bottom-right tray (380px, floating card, spec-tray). */
export function TrayCard({
  title,
  icon,
  onToggleCollapsed,
  collapsed,
  onDismiss,
  className,
  children,
}: {
  title: ReactNode
  icon?: ReactNode
  collapsed?: boolean
  onToggleCollapsed?: () => void
  onDismiss?: () => void
  className?: string
  children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <section
      className={clsxm(
        'bg-background-secondary border-border pointer-events-auto rounded-lg border px-4 py-3.5 shadow-[0_12px_32px_rgb(0_0_0/0.4)]',
        className,
      )}
    >
      <div className="flex items-center gap-2">
        {icon}
        <div className="text-text min-w-0 flex-1 truncate text-sm font-semibold">{title}</div>
        {onToggleCollapsed ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={collapsed ? t('photos.upload.tray.expand') : t('photos.upload.tray.collapse')}
            onClick={onToggleCollapsed}
          >
            {collapsed ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </Button>
        ) : null}
        {onDismiss ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={t('photos.upload.tray.dismiss')}
            onClick={onDismiss}
          >
            <X className="size-3.5" />
          </Button>
        ) : null}
      </div>
      {collapsed ? null : children}
    </section>
  )
}

export function TrayProgress({ value, className }: { value: number, className?: string }) {
  return (
    <div className={clsxm('bg-fill-secondary h-1.5 overflow-hidden rounded-full', className)}>
      <div
        className="bg-accent h-full rounded-full transition-[width] duration-300"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  )
}
