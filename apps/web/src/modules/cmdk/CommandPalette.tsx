import { photoLoader } from '@afilmory/data'
import { clsxm, Spring } from '@afilmory/utils'
import { AnimatePresence, m } from 'motion/react'
import * as React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { usePhotoViewer } from '~/hooks/usePhotoViewer'

interface Command {
  id: string
  title: string
  subtitle?: string
  icon: React.ReactNode
  action: () => void
  keywords?: string[]
}

interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
}

const BRACKET_CORNERS = [
  { cls: 'af-bracket-tl', tx: -22, ty: -22 },
  { cls: 'af-bracket-tr', tx: 22, ty: -22 },
  { cls: 'af-bracket-bl', tx: -22, ty: 22 },
  { cls: 'af-bracket-br', tx: 22, ty: 22 },
] as const

const getLocationTokens = (
  location?: { locationName?: string | null, city?: string | null, country?: string | null } | null,
) => {
  if (!location) {
    return []
  }

  const tokens = [location.locationName, location.city, location.country]
    .map(token => token?.trim())
    .filter((token): token is string => typeof token === 'string' && token.length > 0)

  const uniqueTokens: string[] = []
  const seen = new Set<string>()
  tokens.forEach((token) => {
    const normalized = token.toLowerCase()
    if (!seen.has(normalized)) {
      seen.add(normalized)
      uniqueTokens.push(token)
    }
  })

  return uniqueTokens
}

// Fuzzy search utility
const fuzzyMatch = (text: string, query: string): boolean => {
  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()

  if (lowerText.includes(lowerQuery)) {
    return true
  }

  let queryIndex = 0
  for (let i = 0; i < lowerText.length && queryIndex < lowerQuery.length; i++) {
    if (lowerText[i] === lowerQuery[queryIndex]) {
      queryIndex++
    }
  }
  return queryIndex === lowerQuery.length
}

// Search photos utility
const searchPhotos = (photos: ReturnType<typeof photoLoader.getPhotos>, query: string) => {
  const lowerQuery = query.trim().toLowerCase()
  if (!lowerQuery) {
    return []
  }

  return photos.filter((photo) => {
    const matchesTitle = photo.title?.toLowerCase().includes(lowerQuery)
    const matchesDescription = photo.description?.toLowerCase().includes(lowerQuery)
    const matchesTags = photo.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))
    const matchesCamera
      = photo.exif?.Make?.toLowerCase().includes(lowerQuery) || photo.exif?.Model?.toLowerCase().includes(lowerQuery)
    const matchesLens = photo.exif?.LensModel?.toLowerCase().includes(lowerQuery)
    const locationTokens = getLocationTokens(photo.location)
    const matchesLocation = locationTokens.some(token => token.toLowerCase().includes(lowerQuery))

    return matchesTitle || matchesDescription || matchesTags || matchesCamera || matchesLens || matchesLocation
  })
}

export const CommandPalette = ({ isOpen, onClose }: CommandPaletteProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { openViewer } = usePhotoViewer()

  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isOpen) {
      setQuery('')
      setSelectedIndex(0)
      const timer = setTimeout(() => inputRef.current?.focus(), 50)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isOpen, onClose])

  // Photo search results
  const filteredCommands = useMemo((): Command[] => {
    if (!query.trim()) {
      return []
    }

    const cmds: Command[] = []
    const photos = searchPhotos(photoLoader.getPhotos(), query)
    photos.slice(0, 10).forEach((photo) => {
      const locationTokens = getLocationTokens(photo.location)
      const locationSubtitle = locationTokens.join(', ')
      cmds.push({
        id: `photo-${photo.id}`,
        title: photo.title || photo.id,
        subtitle: photo.description || locationSubtitle || `${photo.exif?.Model || 'Photo'}`,
        icon: <img src={photo.thumbnailUrl} alt={photo.title || 'Photo'} className="h-7 w-7 rounded-md object-cover" />,
        action: () => {
          const allPhotos = photoLoader.getPhotos()
          const photoIndex = allPhotos.findIndex(p => p.id === photo.id)
          if (photoIndex !== -1) {
            openViewer(photoIndex)
            navigate(`/photos/${photo.id}`)
            onClose()
          }
        },
        keywords: [photo.title, photo.description, ...locationTokens, ...(photo.tags || [])].filter(
          Boolean,
        ) as string[],
      })
    })

    return cmds.filter((cmd) => {
      const searchText = `${cmd.title} ${cmd.subtitle || ''} ${cmd.keywords?.join(' ') || ''}`
      return fuzzyMatch(searchText, query)
    })
  }, [query, navigate, onClose, openViewer])

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown': {
          e.preventDefault()
          setSelectedIndex(prev => Math.min(prev + 1, filteredCommands.length - 1))
          break
        }
        case 'ArrowUp': {
          e.preventDefault()
          setSelectedIndex(prev => Math.max(prev - 1, 0))
          break
        }
        case 'Enter': {
          e.preventDefault()
          if (filteredCommands[selectedIndex]) {
            filteredCommands[selectedIndex].action()
          }
          break
        }
      }
    },
    [filteredCommands, selectedIndex],
  )

  // Scroll selected item into view
  useEffect(() => {
    const selectedElement = listRef.current?.children[selectedIndex] as HTMLElement
    if (selectedElement) {
      selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [selectedIndex])

  // Reset selected index when filtered commands change
  useEffect(() => {
    setSelectedIndex(0)
  }, [filteredCommands.length])

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="cmdk"
          className="fixed inset-0 z-9999 flex items-end justify-center bg-black/40 lg:items-start lg:pt-[15vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          onClick={onClose}
        >
          <m.div
            className="border-border bg-background relative w-full max-w-2xl border"
            style={{
              boxShadow: '0 12px 32px rgba(0,0,0,0.45), 0 4px 12px rgba(0,0,0,0.3)',
            }}
            initial={{ opacity: 0, scale: 1.04, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.98, filter: 'blur(6px)' }}
            transition={Spring.smooth(0.32)}
            onClick={e => e.stopPropagation()}
          >
            {BRACKET_CORNERS.map(corner => (
              <m.span
                key={corner.cls}
                aria-hidden
                className={clsxm('af-bracket hidden lg:block', corner.cls)}
                initial={{ opacity: 0, x: corner.tx, y: corner.ty }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, x: corner.tx, y: corner.ty }}
                transition={{ ...Spring.snappy(0.34), delay: 0.06 }}
              />
            ))}

            <div className="overflow-hidden">
              <div className="border-border relative flex items-center gap-2.5 border-b px-3 py-3">
                <i className="i-mingcute-search-line text-text-tertiary shrink-0 text-lg" />
                <input
                  ref={inputRef}
                  type="text"
                  name="search"
                  autoComplete="off"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t('action.search.placeholder')}
                  className="text-text placeholder-text-tertiary flex-1 bg-transparent text-sm outline-none focus-visible:outline-none"
                />
                <button
                  type="button"
                  onClick={onClose}
                  className="border-border bg-fill-quaternary text-text-secondary hover:bg-fill-secondary hover:text-text inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-all duration-200"
                >
                  <i className="i-mingcute-close-line text-sm" />
                  {t('action.close')}
                </button>
              </div>

              <div ref={listRef} className="max-h-[60vh] overflow-y-auto overscroll-contain py-1">
                {filteredCommands.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <i className="i-mingcute-search-line text-text-quaternary mb-3 text-4xl" />
                    <p className="text-text-secondary text-sm">
                      {query.trim() ? t('action.search.no-results') : t('action.search.hint')}
                    </p>
                  </div>
                ) : (
                  filteredCommands.map((cmd, index) => (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={cmd.action}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={clsxm(
                        'command-item group flex w-full items-center gap-2.5 px-3 py-2 text-left transition-all duration-200',
                        selectedIndex === index && 'selected',
                      )}
                    >
                      <div className="bg-fill-tertiary text-text-secondary flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-base transition-all duration-200">
                        {cmd.icon}
                      </div>

                      <div className="flex-1 overflow-hidden">
                        <span className="text-text block truncate text-[13px] font-medium">{cmd.title}</span>
                        {cmd.subtitle && <p className="text-text-secondary truncate text-[11px]">{cmd.subtitle}</p>}
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="border-border bg-fill-quaternary relative border-t px-3 py-1.5">
                <div className="text-text-secondary flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1">
                      <kbd className="border-accent/15 bg-fill-tertiary text-text-secondary rounded-sm border px-1.5 py-0.5 font-mono text-[10px]">
                        ↑↓
                      </kbd>
                      {t('action.navigate')}
                    </span>
                    <span className="flex items-center gap-1">
                      <kbd className="border-accent/15 bg-fill-tertiary text-text-secondary rounded-sm border px-1.5 py-0.5 font-mono text-[10px]">
                        ↵
                      </kbd>
                      {t('action.select')}
                    </span>
                  </div>
                  {filteredCommands.length > 0 && (
                    <span>{t('action.results', { count: filteredCommands.length })}</span>
                  )}
                </div>
              </div>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  )
}
