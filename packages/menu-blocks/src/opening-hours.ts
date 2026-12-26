import { t, type MenuLocale } from './i18n'
import type { PublicMenuPayload } from './payload'

export const OPENING_WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

type Weekday = (typeof OPENING_WEEKDAYS)[number]
type OpeningHours = NonNullable<PublicMenuPayload['restaurant']['opening_hours']>

export function formatTime(value: string): string {
  const [hours, minutes] = value.split(':')
  return hours && minutes ? `${hours.padStart(2, '0')}:${minutes}` : value
}

/** Weekday and `HH:MM` at the restaurant, whatever the guest's time zone. */
export function localMoment(
  date: Date,
  timeZone: string | null | undefined,
): { day: Weekday; time: string } {
  let parts: Intl.DateTimeFormatPart[]
  const options = {
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  } as const
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      ...options,
      timeZone: timeZone ?? undefined,
    }).formatToParts(date)
  } catch {
    parts = new Intl.DateTimeFormat('en-US', options).formatToParts(date)
  }
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return {
    day: read('weekday').toLowerCase() as Weekday,
    time: `${read('hour')}:${read('minute')}`,
  }
}

export function openingStatus(
  hours: OpeningHours,
  date: Date,
  locale: MenuLocale,
): { open: boolean; label: string } {
  const { day, time } = localMoment(date, hours.timezone)
  const windows = (weekday: Weekday) =>
    (hours.days[weekday] ?? []).map((window) => ({
      opens: formatTime(window.opens),
      closes: formatTime(window.closes),
    }))
  const previous =
    OPENING_WEEKDAYS[(OPENING_WEEKDAYS.indexOf(day) + 6) % OPENING_WEEKDAYS.length]

  // A window that ends before it starts runs past midnight.
  const current =
    windows(day).find(({ opens, closes }) =>
      closes > opens ? time >= opens && time < closes : time >= opens,
    ) ??
    windows(previous).find(({ opens, closes }) => closes <= opens && time < closes)
  if (current) {
    return {
      open: true,
      label:
        current.closes === current.opens
          ? t(locale, 'openNow')
          : t(locale, 'openUntil', { time: current.closes }),
    }
  }

  const next = windows(day)
    .map((window) => window.opens)
    .filter((opens) => opens > time)
    .sort()[0]
  return {
    open: false,
    label: next ? t(locale, 'closedOpensAt', { time: next }) : t(locale, 'closed'),
  }
}
