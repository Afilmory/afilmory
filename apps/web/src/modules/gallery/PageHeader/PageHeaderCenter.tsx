import { Spring } from '@afilmory/utils'
import { useAtomValue } from 'jotai'
import { AnimatePresence, m } from 'motion/react'

import { currentSectionTitleAtom } from '../sections/current-section'

/** The section being read, shown once the visitor scrolls into the gallery. */
export const PageHeaderCenter = () => {
  const title = useAtomValue(currentSectionTitleAtom)

  return (
    <AnimatePresence mode="popLayout">
      {title && (
        <m.span
          key={title}
          initial={{ opacity: 0, filter: 'blur(8px)' }}
          animate={{ opacity: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, filter: 'blur(8px)' }}
          transition={Spring.presets.smooth}
          className="text-text absolute left-1/2 hidden -translate-x-1/2 text-sm font-semibold lg:block"
        >
          {title}
        </m.span>
      )}
    </AnimatePresence>
  )
}
