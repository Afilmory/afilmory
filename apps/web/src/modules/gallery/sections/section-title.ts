import type { PhotoSection } from './group-photos'

/** i18next language codes are not all BCP 47 (`jp`). */
export const toIntlLocale = (language: string) => (language === 'jp' ? 'ja' : language)

export const formatSectionDate = (
  section: Pick<PhotoSection, 'scale' | 'start'>,
  language: string,
  now = new Date(),
) => {
  if (section.start === null) {
    return null
  }
  const date = new Date(section.start)
  const locale = toIntlLocale(language)
  if (section.scale === 'year') {
    return new Intl.DateTimeFormat(locale, { year: 'numeric' }).format(date)
  }
  if (section.scale === 'month') {
    return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' }).format(date)
  }
  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat(locale, {
    ...(sameYear ? {} : { year: 'numeric' as const }),
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(date)
}
