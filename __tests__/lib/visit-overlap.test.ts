import { visitsOverlap } from '@/lib/visit-overlap'

const visit = (scheduled_time: string, estimated_duration = 60, latest_start_time: string | null = null) => ({
  scheduled_date: '2026-12-28',
  scheduled_time,
  estimated_duration,
  latest_start_time,
})

describe('visitsOverlap', () => {
  it('finds the same time and a partial overlap, whichever comes first', () => {
    expect(visitsOverlap(visit('09:00'), visit('09:00:00'))).toBe(true)
    expect(visitsOverlap(visit('09:30'), visit('09:00'))).toBe(true)
  })

  it('allows back-to-back visits and other days', () => {
    expect(visitsOverlap(visit('09:00'), visit('10:00'))).toBe(false)
    expect(visitsOverlap(visit('09:00'), { ...visit('09:00'), scheduled_date: '2026-12-29' })).toBe(false)
  })

  it('lets a visit with a start window move out of the way', () => {
    expect(visitsOverlap(visit('09:00'), visit('09:00', 60, '11:00'))).toBe(false)
    expect(visitsOverlap(visit('09:00', 120), visit('09:00', 60, '10:30'))).toBe(true)
  })
})
