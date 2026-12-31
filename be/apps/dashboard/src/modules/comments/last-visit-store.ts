import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { useAuthUserValue } from '~/atoms/auth'

import { commentsLastVisitKey, ensureLastVisit, readLastVisit, recordVisit } from './last-visit'
import { useCurrentWorkspace } from './workspace'

const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab opened Comments.
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function useLastVisitKey(): string | null {
  const user = useAuthUserValue()
  const workspace = useCurrentWorkspace()
  return user?.id && workspace?.id ? commentsLastVisitKey(user.id, workspace.id) : null
}

/** When the owner last opened Comments (the "new since" baseline); null until the user and workspace are known. */
export function useCommentsLastVisit(): string | null {
  const key = useLastVisitKey()
  const value = useSyncExternalStore(subscribe, () => (key ? readLastVisit(localStorage, key) : null))

  useEffect(() => {
    if (key && !value) {
      ensureLastVisit(localStorage, key, new Date())
      emit()
    }
  }, [key, value])

  return value
}

/** Opening Comments: moves the baseline to now and returns the previous one for this visit's "New since" chip. */
export function useRecordCommentsVisit(): string | null {
  const key = useLastVisitKey()
  const recordedRef = useRef<{ key: string, since: string } | null>(null)
  const [since, setSince] = useState<{ key: string, since: string } | null>(null)

  useEffect(() => {
    if (!key) {
      return
    }
    // StrictMode runs this twice; the second run must not replace the baseline with the first run's "now".
    if (recordedRef.current?.key !== key) {
      recordedRef.current = { key, since: recordVisit(localStorage, key, new Date()) }
      emit()
    }
    setSince(recordedRef.current)
  }, [key])

  return since && since.key === key ? since.since : null
}
