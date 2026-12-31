/**
 * "New since last visit" for comments: one timestamp per user and workspace in localStorage. The baseline starts
 * the first time it is read (so a workspace's old comments are not all "new"), and opening Comments moves it to now.
 * Shared by Home's "Needs you" row, the sidebar count and the Comments page chip.
 */

export interface LastVisitStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

const KEY_PREFIX = 'afilmory.dashboard.comments.last-visit'

export function commentsLastVisitKey(userId: string, workspaceId: string): string {
  return `${KEY_PREFIX}:${workspaceId}:${userId}`
}

/** The stored baseline, or null before the first visit (or when the stored value is not a time). */
export function readLastVisit(storage: LastVisitStorage, key: string): string | null {
  let value: string | null
  try {
    value = storage.getItem(key)
  }
  catch {
    return null
  }
  if (!value || Number.isNaN(Date.parse(value))) {
    return null
  }
  return value
}

function writeLastVisit(storage: LastVisitStorage, key: string, value: string): void {
  try {
    storage.setItem(key, value)
  }
  catch {
    // Storage denied (private mode): the count just starts over next time.
  }
}

/** The baseline to count from; writes `now` as the baseline when there is none yet. */
export function ensureLastVisit(storage: LastVisitStorage, key: string, now: Date): string {
  const stored = readLastVisit(storage, key)
  if (stored) {
    return stored
  }
  const value = now.toISOString()
  writeLastVisit(storage, key, value)
  return value
}

/** Opening Comments: returns the baseline this visit's "New since" uses and moves the stored one to `now`. */
export function recordVisit(storage: LastVisitStorage, key: string, now: Date): string {
  const value = now.toISOString()
  const previous = readLastVisit(storage, key) ?? value
  writeLastVisit(storage, key, value)
  return previous
}

export interface NewCommentsSummary {
  count: number
  /** The page was full: `count` is a lower bound. */
  more: boolean
  since: string
  /** Distinct author names, newest first, at most three. */
  authors: string[]
  /** Title of the photo the newest comment is on. */
  firstPhotoTitle: string | null
}

const MAX_AUTHORS = 3

/** One page of GET /comments/all?since=… (newest first) as the counts and names Home and the sidebar show. */
export function summarizeNewComments(
  page: {
    comments: ReadonlyArray<{ userId: string, photo?: { title: string } | null }>
    users: Record<string, { name: string } | undefined>
    nextCursor: string | null
  },
  since: string,
): NewCommentsSummary {
  const authors: string[] = []
  for (const comment of page.comments) {
    const name = page.users[comment.userId]?.name
    if (name && !authors.includes(name)) {
      authors.push(name)
    }
    if (authors.length >= MAX_AUTHORS) {
      break
    }
  }
  return {
    count: page.comments.length,
    more: page.nextCursor !== null,
    since,
    authors,
    firstPhotoTitle: page.comments[0]?.photo?.title ?? null,
  }
}
