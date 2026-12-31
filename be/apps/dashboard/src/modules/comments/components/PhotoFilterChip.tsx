import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@afilmory/ui'
import { Check, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FilterChip } from '~/components/ui-kit'

import type { CommentPhotoPreview } from '../types'

export type PhotoOption = CommentPhotoPreview & { photoId: string }

type PhotoFilterChipProps = {
  options: PhotoOption[]
  selected: PhotoOption | null
  onSelect: (photoId: string | null) => void
}

/** "Photo ▾" chip: picks one of the photos the loaded comments are on. */
export function PhotoFilterChip({ options, selected, onSelect }: PhotoFilterChipProps) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterChip active={Boolean(selected)} trailing={<ChevronDown className="size-3.5" />}>
          <span className="max-w-[180px] truncate">{selected ? selected.title : t('comments.filters.photo')}</span>
        </FilterChip>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
        <DropdownMenuItem onClick={() => onSelect(null)}>
          <span className="flex w-full items-center justify-between gap-2">
            {t('comments.filters.photo-all')}
            {selected ? null : <Check className="size-4 shrink-0" />}
          </span>
        </DropdownMenuItem>
        {options.map(option => (
          <DropdownMenuItem key={option.photoId} onClick={() => onSelect(option.photoId)}>
            <span className="flex w-full min-w-0 items-center gap-2">
              <span className="bg-fill size-6 shrink-0 overflow-hidden rounded">
                {option.thumbnailUrl ? (
                  <img src={option.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 truncate">{option.title}</span>
              {selected?.photoId === option.photoId ? <Check className="size-4 shrink-0" /> : null}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
