import { clsxm } from '@afilmory/utils'
import type { FC, ReactNode } from 'react'

export interface InfoCell {
  label: string
  value: ReactNode
  wide?: boolean
}

type MaybeCell = InfoCell | null | undefined | false | 0 | ''

const isPresent = (value: ReactNode) => value !== null && value !== undefined && value !== '' && value !== false

export const InfoGrid: FC<{ cells: MaybeCell[], className?: string }> = ({ cells, className }) => {
  const present = cells.filter((cell): cell is InfoCell => !!cell && isPresent(cell.value))
  if (present.length === 0) {
    return null
  }
  return (
    <dl className={clsxm('grid grid-cols-2 gap-x-4 gap-y-2.5', className)}>
      {present.map(cell => (
        <div key={cell.label} className={clsxm('min-w-0', cell.wide && 'col-span-2')}>
          <dt className="text-text-tertiary truncate text-[11px] leading-4">{cell.label}</dt>
          <dd
            className="text-text truncate text-[13px] leading-5"
            title={typeof cell.value === 'string' ? cell.value : undefined}
          >
            {cell.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
