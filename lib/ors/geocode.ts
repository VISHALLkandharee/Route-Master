const PELIAS_BASE_URL = 'https://api.heigit.org/pelias/v1'

export interface GeocodedAddress {
  latitude: number
  longitude: number
  /** True when the map only knows the area, such as the town or ZIP code. */
  approximate: boolean
}

/** Map results that are a point in the middle of an area, not a place to park at. */
const AREA_LAYERS = new Set([
  'neighbourhood', 'borough', 'locality', 'localadmin', 'postalcode', 'county', 'macrocounty',
  'region', 'macroregion', 'dependency', 'country', 'coarse',
])

/** ISO 3166 alpha-2/alpha-3 country codes (comma-separated) to search in, if configured. */
export function geocodeCountry(environment: NodeJS.ProcessEnv = process.env): string | null {
  const value = environment.GEOCODE_COUNTRY?.trim().toUpperCase()
  if (!value) return null
  const codes = value.split(',').map((code) => code.trim()).filter(Boolean)
  return codes.length > 0 && codes.every((code) => /^[A-Z]{2,3}$/.test(code)) ? codes.join(',') : null
}

/** The map service didn't answer. The address itself may be fine. */
export class MapServiceError extends Error {
  constructor() {
    super('The map service is not answering right now. Please try again in a few minutes.')
    this.name = 'MapServiceError'
  }
}

/** Null means the map has no such address. Throws MapServiceError when it couldn't be asked. */
export async function geocodeAddress(address: string): Promise<GeocodedAddress | null> {
  const apiKey = process.env.OPENROUTESERVICE_API_KEY
  if (!apiKey) throw new Error('OPENROUTESERVICE_API_KEY is not set')

  const url = new URL(`${PELIAS_BASE_URL}/search`)
  url.searchParams.set('api_key', apiKey)
  url.searchParams.set('text', address)
  url.searchParams.set('size', '1')
  // Without a country limit, an address like "123 Main St" can match anywhere
  // in the world. Set GEOCODE_COUNTRY (e.g. "US") in production.
  const country = geocodeCountry()
  if (country) url.searchParams.set('boundary.country', country)

  let data
  try {
    const response = await fetch(url.toString())
    if (!response.ok) {
      console.error('ORS geocoding failed:', response.status, await response.text())
      // The map understood the request but can't use this text.
      if (response.status === 400 || response.status === 404) return null
      throw new MapServiceError()
    }
    data = await response.json()
  } catch (error) {
    if (error instanceof MapServiceError) throw error
    console.error('ORS geocoding failed:', error)
    throw new MapServiceError()
  }

  const feature = data?.features?.[0]
  if (!feature) return null

  const [longitude, latitude] = feature.geometry.coordinates
  return { latitude, longitude, approximate: AREA_LAYERS.has(feature.properties?.layer) }
}



export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<string | null> {
  const apiKey = process.env.NEXT_PUBLIC_ORS_API_KEY
  if (!apiKey) return null

  const url = new URL(`${PELIAS_BASE_URL}/reverse`)
  url.searchParams.set('api_key', apiKey)
  url.searchParams.set('point.lon', longitude.toString())
  url.searchParams.set('point.lat', latitude.toString())
  url.searchParams.set('size', '1')

  try {
    const response = await fetch(url.toString())
    if (!response.ok) return null
    const data = await response.json()
    return data?.features?.[0]?.properties?.label ?? null
  } catch {
    return null
  }
}
