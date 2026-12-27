export interface TimedVisit {
  scheduled_date: string
  /** HH:mm or HH:mm:ss */
  scheduled_time: string
  latest_start_time?: string | null
  estimated_duration: number
}

const minutes = (time: string) => {
  const [hours, mins] = time.split(':').map(Number)
  return hours * 60 + mins
}

/**
 * True when one person can't do both visits: neither can be finished before
 * the other has to start. A visit with a start window may move inside it.
 * Driving time is not counted here; the route planner does that.
 */
export function visitsOverlap(a: TimedVisit, b: TimedVisit): boolean {
  if (a.scheduled_date !== b.scheduled_date) return false
  const fits = (first: TimedVisit, second: TimedVisit) =>
    minutes(first.scheduled_time) + first.estimated_duration <=
    minutes(second.latest_start_time || second.scheduled_time)
  return !fits(a, b) && !fits(b, a)
}
