import { describeRepeat, seriesDates, seriesHorizon, SERIES_HORIZON_DAYS } from '@/lib/recurrence'

describe('seriesDates', () => {
  it('steps by whole weeks and includes the end date', () => {
    expect(seriesDates('2026-12-01', 2, '2026-12-29')).toEqual([
      '2026-12-01', '2026-12-15', '2026-12-29',
    ])
  })

  it('crosses month and year boundaries', () => {
    expect(seriesDates('2026-12-28', 1, '2027-01-11')).toEqual([
      '2026-12-28', '2027-01-04', '2027-01-11',
    ])
  })

  it('keeps the weekday across a US daylight-saving change', () => {
    // US DST ends on 2026-11-01.
    const dates = seriesDates('2026-10-26', 1, '2026-11-09')
    expect(dates).toEqual(['2026-10-26', '2026-11-02', '2026-11-09'])
  })

  it('returns nothing for an invalid interval', () => {
    expect(seriesDates('2026-12-01', 0, '2027-01-01')).toEqual([])
    expect(seriesDates('2026-12-01', 1.5, '2027-01-01')).toEqual([])
  })
})

describe('seriesHorizon', () => {
  it('counts from today when the series started in the past', () => {
    expect(seriesHorizon('2026-11-01', '2026-12-02')).toBe('2027-02-24')
  })

  it('counts from the start date when the series starts later', () => {
    expect(seriesHorizon('2027-01-10', '2026-12-02')).toBe('2027-04-04')
  })

  it('covers about twelve weeks', () => {
    expect(SERIES_HORIZON_DAYS).toBe(84)
  })
})

describe('describeRepeat', () => {
  it('reads naturally', () => {
    expect(describeRepeat(1)).toBe('Every week')
    expect(describeRepeat(6)).toBe('Every 6 weeks')
  })
})
