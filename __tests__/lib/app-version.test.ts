import { isOutdated } from '@/lib/app-version'

describe('isOutdated', () => {
  it('is true only when a different version is live', () => {
    expect(isOutdated('a', 'b')).toBe(true)
    expect(isOutdated('a', 'a')).toBe(false)
  })

  it('stays quiet when either version is unknown', () => {
    expect(isOutdated('', 'b')).toBe(false)
    expect(isOutdated('a', null)).toBe(false)
    expect(isOutdated('a', '')).toBe(false)
  })
})
