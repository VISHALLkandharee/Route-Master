import { defaultStartTime, visitTimePassed } from '@/lib/visit-time'

const now = new Date(2026, 11, 28, 13, 5)
const at = (scheduled_date: string, scheduled_time: string, latest_start_time?: string) => ({
  scheduled_date,
  scheduled_time,
  latest_start_time,
})

describe('visitTimePassed', () => {
  it('finds an earlier time today and an earlier day', () => {
    expect(visitTimePassed(at('2026-12-28', '13:04'), now)).toBe(true)
    expect(visitTimePassed(at('2026-12-27', '23:59:00'), now)).toBe(true)
  })

  it('accepts this minute, later today and later days', () => {
    expect(visitTimePassed(at('2026-12-28', '13:05'), now)).toBe(false)
    expect(visitTimePassed(at('2026-12-28', '18:00:00'), now)).toBe(false)
    expect(visitTimePassed(at('2027-01-01', '00:00'), now)).toBe(false)
  })

  it('goes by the end of the start window, and ignores an unfinished form', () => {
    expect(visitTimePassed(at('2026-12-28', '09:00', '14:00'), now)).toBe(false)
    expect(visitTimePassed(at('2026-12-28', '09:00', '12:00'), now)).toBe(true)
    expect(visitTimePassed(at('', '09:00'), now)).toBe(false)
    expect(visitTimePassed(at('2026-12-28', ''), now)).toBe(false)
  })
})

describe('defaultStartTime', () => {
  it('starts a new visit for today in the next hour, other days at 9', () => {
    expect(defaultStartTime('2026-12-28', now)).toBe('14:00')
    expect(defaultStartTime('2026-12-29', now)).toBe('09:00')
    expect(defaultStartTime('2026-12-28', new Date(2026, 11, 28, 7, 30))).toBe('09:00')
    expect(defaultStartTime('2026-12-28', new Date(2026, 11, 28, 23, 10))).toBe('09:00')
  })
})
