import { addDays, format, parseISO } from 'date-fns'

/** How far ahead repeating visits are created. The daily cron keeps this window filled. */
export const SERIES_HORIZON_DAYS = 84

export const REPEAT_OPTIONS = [
  { value: 0, label: 'Does not repeat' },
  { value: 1, label: 'Every week' },
  { value: 2, label: 'Every 2 weeks' },
  { value: 3, label: 'Every 3 weeks' },
  { value: 4, label: 'Every 4 weeks' },
  { value: 5, label: 'Every 5 weeks' },
  { value: 6, label: 'Every 6 weeks' },
  { value: 7, label: 'Every 7 weeks' },
  { value: 8, label: 'Every 8 weeks' },
  { value: 10, label: 'Every 10 weeks' },
  { value: 12, label: 'Every 12 weeks' },
] as const

export function describeRepeat(intervalWeeks: number): string {
  if (intervalWeeks === 1) return 'Every week'
  return `Every ${intervalWeeks} weeks`
}

/** Last date to generate visits for, counted from the later of today and the start date. */
export function seriesHorizon(startDate: string, today: string): string {
  const from = startDate > today ? startDate : today
  return format(addDays(parseISO(from), SERIES_HORIZON_DAYS), 'yyyy-MM-dd')
}

/** Visit dates a series produces from startDate through until (inclusive). */
export function seriesDates(startDate: string, intervalWeeks: number, until: string): string[] {
  if (!Number.isInteger(intervalWeeks) || intervalWeeks < 1) return []
  const dates: string[] = []
  let current = parseISO(startDate)
  const end = parseISO(until)
  while (current <= end) {
    dates.push(format(current, 'yyyy-MM-dd'))
    current = addDays(current, intervalWeeks * 7)
  }
  return dates
}
