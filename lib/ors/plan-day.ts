import { optimizeRoute, type OptimizeJob, type OptimizeResult } from '@/lib/ors/optimize'

type TimedJob = OptimizeJob & { timeWindow: [number, number] }

export interface PlannedDay {
  result: OptimizeResult
  /** Stops that would start after their appointment, or end after work hours. */
  conflicts: { jobId: string; minutesLate: number }[]
}

interface PlanDayInput {
  start: { latitude: number; longitude: number }
  jobs: TimedJob[]
  /** Unix seconds. */
  workday: [number, number]
  now: number
}

const DAY = 24 * 60 * 60
/** How late a stop may start, step by step, when it can't be reached on time. */
const ALLOWED_LATENESS = [0, 30 * 60, 2 * 60 * 60, Infinity]
const MAX_ATTEMPTS = 5

/**
 * Plan the order of a day around its appointment times.
 *
 * When one stop can't be reached on time, only that stop is allowed to run
 * late, by as little as possible. The other clients keep their times. A stop
 * is never dropped because of its time; it is reported as a conflict instead.
 */
export async function planDay(
  { start, jobs, workday: [workdayStart, workdayEnd], now }: PlanDayInput,
  optimize: typeof optimizeRoute = optimizeRoute,
): Promise<PlannedDay | null> {
  // Planning today at noon: the van can't leave at 8 this morning.
  const isToday = now > workdayStart && now < workdayStart + DAY
  const departure = isToday ? now : workdayStart
  const openEnd = departure + 2 * DAY

  // Once a time has passed, lateness counts from now, so a missed visit comes
  // soon instead of at the end of the day.
  const latestStart = (job: TimedJob, step: number) =>
    step === 0
      ? job.timeWindow[1]
      : Math.min(openEnd, Math.max(job.timeWindow[1], departure) + ALLOWED_LATENESS[step])

  const level = new Map(jobs.map((job) => [job.id, 0]))
  let best: OptimizeResult | null = null

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const withinHours = attempt === 0 && departure < workdayEnd
    const result = await optimize(
      start,
      jobs.map((job) => ({
        ...job,
        timeWindow: [job.timeWindow[0], latestStart(job, level.get(job.id)!)],
      })),
      [departure, withinHours ? workdayEnd : openEnd],
    )
    if (!result) {
      if (!best) return null
      break
    }
    if (!best || result.unassignedJobIds.length <= best.unassignedJobIds.length) best = result
    if (result.unassignedJobIds.length === 0) break

    // First only allow work after hours; that alone may keep every time.
    if (withinHours) continue

    const lastStep = ALLOWED_LATENESS.length - 1
    for (const job of jobs) {
      if (!result.unassignedJobIds.includes(job.id)) continue
      const next = attempt >= MAX_ATTEMPTS - 2 ? lastStep : Math.min(level.get(job.id)! + 1, lastStep)
      level.set(job.id, next)
    }
  }
  if (!best) return null

  // Still missing stops: see if plain road order can include more of them.
  if (best.unassignedJobIds.length > 0) {
    const roadOnly = await optimize(
      start,
      jobs.map(({ id, latitude, longitude, estimatedDurationMinutes }) => ({
        id,
        latitude,
        longitude,
        estimatedDurationMinutes,
      })),
      [departure, openEnd],
    )
    if (roadOnly && roadOnly.unassignedJobIds.length < best.unassignedJobIds.length) best = roadOnly
  }

  const jobById = new Map(jobs.map((job) => [job.id, job]))
  const conflicts = best.stops.flatMap(({ jobId, arrivalSeconds, serviceSeconds }) => {
    const [earliest, latest] = jobById.get(jobId)!.timeWindow
    const begins = Math.max(arrivalSeconds, earliest)
    const minutesLate = Math.max(0, Math.round((begins - latest) / 60))
    const endsAfterHours = begins + serviceSeconds > workdayEnd
    return minutesLate > 0 || endsAfterHours ? [{ jobId, minutesLate }] : []
  })
  return { result: best, conflicts }
}
