import { format } from 'date-fns'

/** "2026-12-28T09:00" in the clock this device shows, like "Today" in the app. */
const stamp = (now: Date) => format(now, "yyyy-MM-dd'T'HH:mm")

/**
 * True when the visit could no longer start: its time, or the end of its
 * start window, is before now. The current minute still counts as now.
 */
export function visitTimePassed(
  visit: { scheduled_date: string; scheduled_time: string; latest_start_time?: string | null },
  now: Date = new Date(),
): boolean {
  if (!visit.scheduled_date || !visit.scheduled_time) return false
  const last = (visit.latest_start_time || visit.scheduled_time).slice(0, 5)
  return `${visit.scheduled_date}T${last}` < stamp(now)
}

/** 9 AM, or the next full hour when a new visit is for today and 9 AM is gone. */
export function defaultStartTime(date: string, now: Date = new Date()): string {
  if (date !== format(now, 'yyyy-MM-dd') || now.getHours() < 9 || now.getHours() >= 23) return '09:00'
  return `${String(now.getHours() + 1).padStart(2, '0')}:00`
}
