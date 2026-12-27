import type { OptimizeJob, OptimizeResult } from '@/lib/ors/optimize'
import { planDay } from '@/lib/ors/plan-day'

const H = 3600
const DRIVE = 600

/** Visits in order of their windows, ten minutes apart, dropping what can't fit. */
async function fakeSolver(
  _start: unknown,
  jobs: OptimizeJob[],
  vehicle?: [number, number],
): Promise<OptimizeResult> {
  const [from, until] = vehicle ?? [0, Infinity]
  const stops: OptimizeResult['stops'] = []
  const unassignedJobIds: string[] = []
  let clock = from
  for (const job of [...jobs].sort((a, b) => (a.timeWindow?.[1] ?? 0) - (b.timeWindow?.[1] ?? 0))) {
    const [earliest, latest] = job.timeWindow ?? [0, Infinity]
    const arrivalSeconds = clock + DRIVE
    const begins = Math.max(arrivalSeconds, earliest)
    const serviceSeconds = job.estimatedDurationMinutes * 60
    if (job.id === 'island' || begins > latest || begins + serviceSeconds > until) {
      unassignedJobIds.push(job.id)
      continue
    }
    stops.push({ jobId: job.id, arrivalSeconds, serviceSeconds })
    clock = begins + serviceSeconds
  }
  return { orderedJobIds: stops.map((s) => s.jobId), unassignedJobIds, distanceMeters: 0, durationSeconds: 0, stops }
}

const at = (id: string, hour: number, minutes = 60) => ({
  id,
  latitude: 0,
  longitude: 0,
  estimatedDurationMinutes: minutes,
  timeWindow: [hour * H, hour * H] as [number, number],
})
const day = (jobs: ReturnType<typeof at>[], now = 0, solver = jest.fn(fakeSolver)) => ({
  solver,
  plan: planDay(
    { start: { latitude: 0, longitude: 0 }, jobs, workday: [8 * H, 17 * H], now },
    solver as unknown as typeof import('@/lib/ors/optimize').optimizeRoute,
  ),
})

describe('planDay', () => {
  it('asks once and reports nothing when every time works', async () => {
    const { plan, solver } = day([at('a', 9), at('b', 12)])
    expect(await plan).toMatchObject({ result: { orderedJobIds: ['a', 'b'] }, conflicts: [] })
    expect(solver).toHaveBeenCalledTimes(1)
  })

  it('moves only the visit that clashes; the others keep their times', async () => {
    const { plan } = day([at('a', 9), at('clash', 9), at('b', 12), at('c', 14)])
    const result = await plan
    expect(result?.result.unassignedJobIds).toEqual([])
    expect(result?.conflicts).toEqual([{ jobId: 'clash', minutesLate: 70 }])
    expect(result?.result.orderedJobIds).toEqual(['a', 'clash', 'b', 'c'])
  })

  it('keeps the time of a visit that only ends after work hours', async () => {
    expect((await day([at('a', 9), at('late', 16.5)]).plan)?.conflicts).toEqual([{ jobId: 'late', minutesLate: 0 }])
  })

  it('starts from now when planning today at noon, and keeps later times', async () => {
    const result = await day([at('missed', 9), at('b', 14)], 12 * H).plan
    expect(result?.conflicts.map((c) => c.jobId)).toEqual(['missed'])
    expect(result?.result.orderedJobIds).toEqual(['missed', 'b'])
  })

  it('leaves out an address no road reaches without breaking the order of the rest', async () => {
    const { plan, solver } = day([at('b', 12), at('island', 10), at('a', 9)])
    const result = await plan
    expect(result?.result).toMatchObject({ orderedJobIds: ['a', 'b'], unassignedJobIds: ['island'] })
    expect(result?.conflicts).toEqual([])
    expect(solver.mock.calls.length).toBeLessThanOrEqual(6)
  })

  it('gives up only when the map service never answers', async () => {
    expect(await day([at('a', 9)], 0, jest.fn(async () => null) as never).plan).toBeNull()
  })
})
