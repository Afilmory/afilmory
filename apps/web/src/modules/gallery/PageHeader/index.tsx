import { LinearBlur } from '@afilmory/ui'

import { FilterButton } from '../filters/FilterButton'
import { PageHeaderCenter } from './PageHeaderCenter'
import { PageHeaderLeft } from './PageHeaderLeft'
import { PageHeaderRight } from './PageHeaderRight'
import { WanderToggle } from './WanderToggle'

export const PageHeader = () => {
  return (
    <header className="fixed top-0 right-0 left-0 z-100">
      <LinearBlur
        className="pointer-events-none absolute inset-x-0 z-[-1] h-15"
        tint="var(--color-background)"
        strength={128}
        side="top"
      />
      <div className="flex h-12 items-center justify-between gap-2 px-3 lg:h-12 lg:gap-3 lg:px-4">
        <PageHeaderLeft />
        <PageHeaderCenter />
        <div className="flex items-center gap-1.5 lg:gap-2">
          <WanderToggle />
          <FilterButton />
          <PageHeaderRight />
        </div>
      </div>
    </header>
  )
}
