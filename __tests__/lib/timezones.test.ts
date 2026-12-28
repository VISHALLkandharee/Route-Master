import { timezoneOptions } from '@/lib/timezones'

describe('timezoneOptions', () => {
  it('offers Phoenix without needing the browser to report it', () => {
    expect(timezoneOptions('UTC')).toContain('America/Phoenix')
  })

  it('keeps a saved zone that is not in the list, without repeating known ones', () => {
    expect(timezoneOptions('America/Boise')[0]).toBe('America/Boise')
    const options = timezoneOptions('America/Phoenix')
    expect(new Set(options).size).toBe(options.length)
  })

  it('lists only zones the app can use', () => {
    for (const timeZone of timezoneOptions('')) {
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone })).not.toThrow()
    }
  })
})
