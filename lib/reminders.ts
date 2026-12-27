import { addDays, format, parseISO } from 'date-fns'
import { formatClock } from '@/lib/format'
import { joinNames } from '@/lib/pets'
import { firstName } from '@/lib/sms/link'

export interface VisitToRemind {
  scheduled_date: string
  scheduled_time: string
  latest_start_time: string | null
}

/** "at 9:00 AM", or "between 9:00 AM and 9:30 AM" for a start window. */
export function visitTime(visit: Pick<VisitToRemind, 'scheduled_time' | 'latest_start_time'>): string {
  const start = formatClock(visit.scheduled_time)
  const latest = visit.latest_start_time ? formatClock(visit.latest_start_time) : start
  return latest === start ? `at ${start}` : `between ${start} and ${latest}`
}

/** "Coco and Bruno's groom" or "your visit". Long lists read badly. */
export function visitName(petNames: string[]): string {
  return petNames.length > 0 && petNames.length <= 3 ? `${joinNames(petNames)}'s groom` : 'your visit'
}

/** The reminder a groomer sends from their own phone, the day before. */
export function reminderMessage(
  visit: VisitToRemind,
  clientName: string,
  petNames: string[],
  businessName: string,
): string {
  const business = businessName.trim()
  const day = format(parseISO(visit.scheduled_date), 'EEEE, MMMM d')
  return `Hi ${firstName(clientName)}${business ? `, it's ${business}` : ''}. A reminder that ${visitName(petNames)} is tomorrow, ${day}, ${visitTime(visit)}. Reply here if you need to change anything.`
}

/** Tomorrow's date where the groomer works, as jobs.scheduled_date holds it. */
export function tomorrowIn(timeZone: string | null, now = new Date()): string {
  const parts: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' }
  let today: string
  try {
    today = new Intl.DateTimeFormat('en-CA', { ...parts, timeZone: timeZone ?? 'UTC' }).format(now)
  } catch {
    today = new Intl.DateTimeFormat('en-CA', { ...parts, timeZone: 'UTC' }).format(now)
  }
  return format(addDays(parseISO(today), 1), 'yyyy-MM-dd')
}
