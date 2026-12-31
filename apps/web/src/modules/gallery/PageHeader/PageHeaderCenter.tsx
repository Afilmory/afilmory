import { clsxm, Spring } from '@afilmory/utils'
import { useAtomValue } from 'jotai'
import { AnimatePresence, m } from 'motion/react'

import { currentSectionTitleAtom } from '../sections/current-section'

/**
 * The section being read, shown once the visitor scrolls into the gallery.
 * `center`: centred over the desktop bar. `inline`: in the phone bar's left slot, truncated to fit.
 */
export const PageHeaderCenter = ({ variant = 'center' }: { variant?: 'center' | 'inline' }) => {
  const title = useAtomValue(currentSectionTitleAtom)

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {title && (
        <m.span
          key={title}
          initial={{ opacity: 0, filter: 'blur(8px)' }}
          animate={{ opacity: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, filter: 'blur(8px)' }}
          transition={Spring.presets.smooth}
          className={clsxm(
            'text-text text-sm font-semibold',
            variant === 'center' ? 'absolute left-1/2 hidden -translate-x-1/2 lg:block' : 'block min-w-0 truncate',
          )}
        >
          {title}
        </m.span>
      )}
    </AnimatePresence>
  )
}
