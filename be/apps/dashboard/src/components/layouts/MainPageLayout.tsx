import { Spring } from '@afilmory/utils'
import { m } from 'motion/react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { createContext, use, useCallback, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { PageHeader } from '~/components/ui-kit/PageHeader'

type HeaderActionState = {
  disabled: boolean
  loading: boolean
}

const defaultHeaderActionState: HeaderActionState = {
  disabled: false,
  loading: false,
}

type MainPageLayoutContextValue = {
  headerActionsContainer: HTMLDivElement | null
  headerActionState: HeaderActionState
  setHeaderActionState: Dispatch<SetStateAction<HeaderActionState>>
}

const MainPageLayoutContext = createContext<MainPageLayoutContextValue | null>(null)

export function useMainPageLayout() {
  const context = use(MainPageLayoutContext)

  if (!context) {
    throw new Error('useMainPageLayout must be used within MainPageLayout')
  }

  return context
}

type MainPageLayoutProps = {
  title: string
  description?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  children: ReactNode
}

// eslint-disable-next-line react-refresh/only-export-components
function MainPageLayoutBase({ title, description, actions, footer, children }: MainPageLayoutProps) {
  const [headerActionsContainer, setHeaderActionsContainer] = useState<HTMLDivElement | null>(null)
  const [headerActionState, setHeaderActionState] = useState<HeaderActionState>(defaultHeaderActionState)

  const assignActionsContainer = useCallback((node: HTMLDivElement | null) => {
    setHeaderActionsContainer(node)
  }, [])

  const contextValue = useMemo<MainPageLayoutContextValue>(
    () => ({
      headerActionsContainer,
      headerActionState,
      setHeaderActionState,
    }),
    [headerActionsContainer, headerActionState],
  )

  return (
    <MainPageLayoutContext value={contextValue}>
      <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={Spring.presets.smooth}>
        <PageHeader
          title={title}
          description={description}
          actions={(
            <>
              {actions}
              <div ref={assignActionsContainer} className="flex items-center gap-2 empty:hidden" />
            </>
          )}
        />

        <section>{children}</section>

        {footer ? (
          <footer className="relative py-4">
            <div className="relative">{footer}</div>
          </footer>
        ) : null}
      </m.div>
    </MainPageLayoutContext>
  )
}

type MainPageLayoutActionsProps = {
  children: ReactNode
}

/** Renders its children into the page header's action group (or the narrow top bar). */
// eslint-disable-next-line react-refresh/only-export-components
function MainPageLayoutActions({ children }: MainPageLayoutActionsProps) {
  const { headerActionsContainer } = useMainPageLayout()

  if (!headerActionsContainer) {
    return null
  }

  return createPortal(children, headerActionsContainer)
}

export const MainPageLayout = Object.assign(MainPageLayoutBase, {
  Actions: MainPageLayoutActions,
})
