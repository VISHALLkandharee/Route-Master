import { parsePhoneDigits } from '@/lib/sms/link'

const KM_PER_MILE = 1.609344

/** Miles are used here. Other America/ zones (Canada, Mexico) use kilometres. */
const MILES_ZONES = new Set([
  'Europe/London', 'Pacific/Honolulu', 'America/New_York', 'America/Detroit', 'America/Chicago',
  'America/Menominee', 'America/Denver', 'America/Boise', 'America/Phoenix', 'America/Los_Angeles',
  'America/Anchorage', 'America/Juneau', 'America/Sitka', 'America/Metlakatla', 'America/Yakutat',
  'America/Nome', 'America/Adak', 'America/Puerto_Rico', 'America/Louisville', 'America/Indianapolis',
])

/** Miles in the US and UK, kilometres elsewhere. An unset zone (UTC) gets miles. */
export function usesMiles(timezone: string | null | undefined): boolean {
  if (!timezone || timezone === 'UTC') return true
  return MILES_ZONES.has(timezone) || /^(US\/|America\/(Indiana|Kentucky|North_Dakota)\/)/.test(timezone)
}

/** "16.0 mi" or "25.8 km" */
export function formatDistance(km: number, timezone: string | null | undefined): string {
  return usesMiles(timezone) ? `${(km / KM_PER_MILE).toFixed(1)} mi` : `${km.toFixed(1)} km`
}

/** "09:00:00" as "9:00 AM" */
export function formatClock(time: string): string {
  const [hours, minutes] = time.split(':')
  const hour = Number(hours)
  return `${hour % 12 || 12}:${minutes} ${hour >= 12 ? 'PM' : 'AM'}`
}

/** Link that starts a phone call, or null when the number can't be dialled. */
export function telHref(phone: string): string | null {
  const number = parsePhoneDigits(phone)
  return number ? `tel:${number}` : null
}
