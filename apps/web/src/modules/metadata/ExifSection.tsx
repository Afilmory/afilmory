import { clsxm } from '@afilmory/utils'
import type { FC, PropsWithChildren, ReactNode } from 'react'

interface ExifSectionProps {
  title: ReactNode
  action?: ReactNode
  className?: string
  ariaLabel?: string
}

export const ExifSection: FC<PropsWithChildren<ExifSectionProps>> = ({
  title,
  action,
  className,
  ariaLabel,
  children,
}) => (
  <section
    className={clsxm('flex flex-col gap-2.5 border-t border-white/5 pt-4 first:border-t-0 first:pt-0', className)}
    aria-label={ariaLabel}
  >
    <div className="flex items-center justify-between gap-2">
      <h4 className="text-text-secondary text-xs font-semibold tracking-wide">{title}</h4>
      {action}
    </div>
    {children}
  </section>
)

export const ExifRowGroup: FC<PropsWithChildren<{ className?: string }>> = ({ className, children }) => (
  <div className={clsxm('flex flex-col gap-1.5 text-sm', className)}>{children}</div>
)
