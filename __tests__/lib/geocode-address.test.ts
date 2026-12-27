import { geocodeAddress, MapServiceError } from '@/lib/ors/geocode'

describe('geocodeAddress', () => {
  const realFetch = global.fetch
  beforeEach(() => {
    process.env.OPENROUTESERVICE_API_KEY = 'test'
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    global.fetch = realFetch
    delete process.env.OPENROUTESERVICE_API_KEY
    jest.restoreAllMocks()
  })
  const answer = (status: number, body: unknown) => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  }

  it('returns null when the map has no such address', async () => {
    answer(200, { features: [] })
    await expect(geocodeAddress('nowhere')).resolves.toBeNull()
    answer(400, {})
    await expect(geocodeAddress('?')).resolves.toBeNull()
  })

  it('says so when the map service is down, over its limit or unreachable', async () => {
    for (const status of [403, 429, 500, 503]) {
      answer(status, {})
      await expect(geocodeAddress('1 Main St')).rejects.toBeInstanceOf(MapServiceError)
    }
    global.fetch = jest.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch
    await expect(geocodeAddress('1 Main St')).rejects.toBeInstanceOf(MapServiceError)
  })
})
