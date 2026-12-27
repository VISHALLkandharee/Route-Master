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

  it('tells a street address from the middle of a town', async () => {
    const found = (properties?: object) => ({ features: [{ geometry: { coordinates: [-112.07, 33.45] }, properties }] })
    for (const layer of ['address', 'venue', 'street']) {
      answer(200, found({ layer }))
      await expect(geocodeAddress('1 Main St')).resolves.toEqual({ latitude: 33.45, longitude: -112.07, approximate: false })
    }
    for (const layer of ['locality', 'postalcode', 'county', 'region', 'country']) {
      answer(200, found({ layer }))
      await expect(geocodeAddress('1 Nowhere St, Phoenix')).resolves.toMatchObject({ approximate: true })
    }
    answer(200, found())
    await expect(geocodeAddress('1 Main St')).resolves.toMatchObject({ approximate: false })
  })
})
