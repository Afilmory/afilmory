import { Checkbox } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'

import type { DeleteStorageChoice } from '../../photo-status'

type DeleteFromStorageOptionProps = {
  kind: DeleteStorageChoice['kind']
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
}

/** Delete prompt body: own storage offers to delete the files too (checked) and says a kept file comes back on import (D10). */
export function DeleteFromStorageOption({ kind, defaultChecked = false, onChange }: DeleteFromStorageOptionProps) {
  const { t } = useTranslation()
  if (kind === 'managed') {
    return <p className="text-text-secondary my-2 text-left text-xs">{t('photos.delete.managed')}</p>
  }
  if (kind === 'none') {
    return null
  }
  return (
    <label className="text-text my-2 flex w-full items-start gap-3 text-left">
      <Checkbox
        size="md"
        defaultChecked={defaultChecked}
        onCheckedChange={(value) => {
          onChange?.(Boolean(value))
        }}
      />
      <div className="text-sm leading-relaxed">
        <p className="font-medium">{t('photos.delete.option.title')}</p>
        <p className="text-text-tertiary text-xs">{t('photos.delete.option.hint')}</p>
      </div>
    </label>
  )
}
