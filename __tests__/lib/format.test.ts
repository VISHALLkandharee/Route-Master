import { formatClock, formatDistance, telHref, usesMiles } from '@/lib/format'
import { smsHref } from '@/lib/sms/link'

describe('format', () => {
  it('shows 12-hour times', () => {
    expect(formatClock('00:05:00')).toBe('12:05 AM')
    expect(formatClock('09:00')).toBe('9:00 AM')
    expect(formatClock('12:30:00')).toBe('12:30 PM')
    expect(formatClock('17:45:00')).toBe('5:45 PM')
  })

  it('uses miles in the US and UK and kilometres elsewhere', () => {
    expect(formatDistance(16.09344, 'America/Chicago')).toBe('10.0 mi')
    expect(formatDistance(16.09344, 'America/Toronto')).toBe('16.1 km')
    expect(formatDistance(16.09344, 'Australia/Sydney')).toBe('16.1 km')
    for (const zone of ['UTC', undefined, 'Europe/London', 'America/Indiana/Knox']) expect(usesMiles(zone)).toBe(true)
  })

  it('builds call and text links only for real numbers', () => {
    expect(telHref('(512) 555-0142')).toBe('tel:5125550142')
    expect(telHref('+1 512 555 0142')).toBe('tel:+15125550142')
    expect(telHref('none')).toBeNull()
    expect(smsHref('512 555 0142', '')).toBe('sms:5125550142')
  })
})
