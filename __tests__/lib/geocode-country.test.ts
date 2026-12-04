import { geocodeCountry } from '@/lib/ors/geocode'

const env = (value?: string) => ({ GEOCODE_COUNTRY: value } as unknown as NodeJS.ProcessEnv)

describe('geocodeCountry', () => {
  it('is off when unset or blank', () => {
    expect(geocodeCountry(env())).toBeNull()
    expect(geocodeCountry(env('  '))).toBeNull()
  })

  it('normalises country codes', () => {
    expect(geocodeCountry(env(' us '))).toBe('US')
    expect(geocodeCountry(env('us, ca'))).toBe('US,CA')
    expect(geocodeCountry(env('USA'))).toBe('USA')
  })

  it('ignores values that are not country codes', () => {
    expect(geocodeCountry(env('United States'))).toBeNull()
    expect(geocodeCountry(env('US;DROP'))).toBeNull()
  })
})
