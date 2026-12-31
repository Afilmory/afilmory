import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@afilmory/ui'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { FilterChip } from '~/components/ui-kit/FilterChip'

import type { PhotoLibraryView, PhotoSort } from '../../photo-library-view'
import { PHOTO_SORTS } from '../../photo-library-view'

const SORT_LABEL_KEYS = {
  'uploaded-desc': 'photos.sort.uploaded-desc',
  'uploaded-asc': 'photos.sort.uploaded-asc',
  'captured-desc': 'photos.sort.captured-desc',
  'captured-asc': 'photos.sort.captured-asc',
} as const satisfies Record<PhotoSort, I18nKeys>

type PhotoLibraryToolbarProps = {
  view: PhotoLibraryView
  totalCount: number
  attentionCount: number
  tags: string[]
  cameras: string[]
  onChange: (patch: Partial<Record<'filter' | 'tag' | 'camera' | 'sort', string | null>>) => void
}

function PickerChip({
  label,
  value,
  anyLabel,
  options,
  onSelect,
}: {
  label: ReactNode
  value: string | null
  anyLabel: string
  options: string[]
  onSelect: (value: string | null) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterChip
          active={Boolean(value)}
          disabled={options.length === 0}
          trailing={<ChevronDown className="size-3.5" />}
        >
          {value ?? label}
        </FilterChip>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 min-w-[180px] overflow-y-auto">
        <DropdownMenuItem active={!value} onSelect={() => onSelect(null)}>
          {anyLabel}
        </DropdownMenuItem>
        {options.map(option => (
          <DropdownMenuItem key={option} active={option === value} onSelect={() => onSelect(option)}>
            {option}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Chips row of the library: All / Needs attention (n) / Tag / Camera, sort on the right. */
export function PhotoLibraryToolbar({
  view,
  totalCount,
  attentionCount,
  tags,
  cameras,
  onChange,
}: PhotoLibraryToolbarProps) {
  const { t, i18n } = useTranslation()
  const format = (value: number) => value.toLocaleString(i18n.language)

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <FilterChip active={!view.attention} count={format(totalCount)} onClick={() => onChange({ filter: null })}>
        {t('photos.filter.all')}
      </FilterChip>
      {attentionCount > 0 || view.attention ? (
        <FilterChip
          tone="warn"
          active={view.attention}
          icon={<AlertTriangle className="size-3.5" />}
          count={format(attentionCount)}
          onClick={() => onChange({ filter: view.attention ? null : 'attention' })}
        >
          {t('photos.filter.attention')}
        </FilterChip>
      ) : null}
      <PickerChip
        label={t('photos.filter.tag')}
        value={view.tag}
        anyLabel={t('photos.filter.any-tag')}
        options={tags}
        onSelect={tag => onChange({ tag })}
      />
      <PickerChip
        label={t('photos.filter.camera')}
        value={view.camera}
        anyLabel={t('photos.filter.any-camera')}
        options={cameras}
        onSelect={camera => onChange({ camera })}
      />
      <span className="flex-1" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip trailing={<ChevronDown className="size-3.5" />}>{t(SORT_LABEL_KEYS[view.sort])}</FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[180px]">
          {PHOTO_SORTS.map(sort => (
            <DropdownMenuItem
              key={sort}
              active={sort === view.sort}
              onSelect={() => onChange({ sort: sort === 'uploaded-desc' ? null : sort })}
            >
              {t(SORT_LABEL_KEYS[sort])}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
