/** Time zones offered in setup and Settings. Phoenix has its own: no daylight saving. */
const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Australia/Sydney',
]

/** The common zones, with the current one first when it isn't among them. */
export function timezoneOptions(current: string): string[] {
  return current && !COMMON_TIMEZONES.includes(current)
    ? [current, ...COMMON_TIMEZONES]
    : COMMON_TIMEZONES
}
