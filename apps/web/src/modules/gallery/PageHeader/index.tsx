import { LinearBlur } from '@afilmory/ui'
import { useAtomValue } from 'jotai'

import { useMobile } from '~/hooks/useMobile'

import { FilterButton } from '../filters/FilterButton'
import { currentSectionTitleAtom } from '../sections/current-section'
import { PageHeaderCenter } from './PageHeaderCenter'
import { PageHeaderLeft } from './PageHeaderLeft'
import { PageHeaderRight } from './PageHeaderRight'
import { WanderToggle } from './WanderToggle'

export const PageHeader = () => {
  const isMobile = useMobile()
  const sectionTitle = useAtomValue(currentSectionTitleAtom)

  return (
    <header className="fixed top-0 right-0 left-0 z-100">
      <LinearBlur
        className="pointer-events-none absolute inset-x-0 z-[-1] h-15"
        tint="var(--color-background)"
        strength={128}
        side="top"
      />
      <div className="flex h-12 items-center justify-between gap-2 px-3 lg:h-12 lg:gap-3 lg:px-4">
        {isMobile ? (
          // Phones: once scrolled into the gallery, the section takes the site name's place.
          <div className="flex min-w-0 flex-1 items-center">
            {sectionTitle ? <PageHeaderCenter variant="inline" /> : <PageHeaderLeft />}
          </div>
        ) : (
          <>
            <PageHeaderLeft />
            <PageHeaderCenter />
          </>
        )}
        <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
          <WanderToggle />
          <FilterButton />
          <PageHeaderRight />
        </div>
      </div>
    </header>
  )
}
