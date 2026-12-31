/** Status tones shared by the ui-kit: ok = live/done, warn = needs the owner, bad = failed/over limit, info = new, neutral = plain fact. */
export type StatusTone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral'

/** Tinted pill fill + text per tone (Pastel green / orange / red / accent, grey for neutral). */
export const TONE_PILL_CLASS: Record<StatusTone, string> = {
  ok: 'bg-green/14 text-green',
  warn: 'bg-orange/14 text-orange',
  bad: 'bg-red/14 text-red',
  info: 'bg-accent/14 text-accent',
  neutral: 'bg-fill-secondary text-text-secondary',
}
