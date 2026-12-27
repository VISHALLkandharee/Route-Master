/** Column names people really have in their files, for each field we read. */
const COLUMN_NAMES = {
  full_name: ['full_name', 'name', 'client', 'client_name', 'customer', 'customer_name', 'owner', 'owner_name', 'pet_parent', 'contact_name'],
  first_name: ['first_name', 'first', 'client_first_name', 'owner_first_name'],
  last_name: ['last_name', 'last', 'surname', 'client_last_name', 'owner_last_name'],
  phone: ['phone', 'phone_number', 'mobile', 'mobile_phone', 'mobile_number', 'cell', 'cell_phone', 'cell_number', 'telephone', 'tel', 'primary_phone', 'contact_number', 'home_phone'],
  address: ['address', 'street_address', 'street', 'full_address', 'home_address', 'service_address', 'address_1', 'address_line_1'],
  address_2: ['address_2', 'address_line_2', 'unit', 'apt'],
  city: ['city', 'town'],
  state: ['state', 'province', 'county'],
  zip: ['zip', 'zip_code', 'zipcode', 'postal_code', 'postcode'],
  email: ['email', 'email_address', 'e_mail'],
  service_type: ['service_type'],
  preferred_contact: ['preferred_contact', 'contact_preference', 'contact_method', 'preferred_contact_method'],
  notes: ['notes', 'note', 'comments', 'comment', 'client_notes'],
  pet_name: ['pet_name', 'pet_names', 'pet', 'pets', 'dog', 'dogs', 'dog_name', 'dog_names', 'animal', 'animal_name'],
  pet_breed: ['pet_breed', 'breed', 'breeds', 'dog_breed'],
  last_visit: ['last_visit', 'last_visit_date', 'last_appointment', 'last_appointment_date', 'last_appt', 'last_groom', 'last_groomed', 'last_service', 'last_service_date', 'last_seen'],
  repeat_weeks: ['repeat_weeks', 'repeat_every_weeks', 'every_weeks', 'every_n_weeks', 'weeks', 'frequency', 'interval', 'visit_frequency', 'grooming_frequency', 'rebook_weeks'],
} as const

export type CsvField = keyof typeof COLUMN_NAMES

const squash = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, '')

const FIELD_BY_NAME = new Map<string, CsvField>(
  (Object.entries(COLUMN_NAMES) as [CsvField, readonly string[]][]).flatMap(([field, names]) =>
    names.map((name) => [squash(name), field] as const),
  ),
)

/** "Mobile Phone" and "mobile_phone" both mean phone. Unknown columns: null. */
export function fieldForHeader(header: string): CsvField | null {
  return FIELD_BY_NAME.get(squash(header)) ?? null
}

/** Excel saves some regions' files with ; or tabs instead of commas. */
export function detectDelimiter(text: string): ',' | ';' | '\t' {
  const header = text.replace(/^\uFEFF/, '').split(/\r?\n/).find((line) => line.trim()) ?? ''
  const unquoted = header.replace(/"[^"]*"/g, '')
  if (unquoted.includes(',')) return ','
  if (unquoted.includes(';')) return ';'
  if (unquoted.includes('\t')) return '\t'
  return ','
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function toIsoDate(year: number, month: number, day: number): string | null {
  const fullYear = year < 100 ? 2000 + year : year
  const date = new Date(Date.UTC(fullYear, month - 1, day))
  const real =
    fullYear >= 2000 && fullYear < 2100 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return real ? date.toISOString().slice(0, 10) : null
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/

/**
 * 03/04/2026 is March 4 in the US and April 3 elsewhere. One value such as
 * 25/12/2026 settles it for the whole column; without one, US order is used.
 */
export function isDayFirst(values: string[]): boolean {
  return values.some((value) => {
    const match = value.trim().match(NUMERIC_DATE)
    return !!match && Number(match[1]) > 12 && Number(match[2]) <= 12
  })
}

/** yyyy-MM-dd, or null when the text is not a date we are sure about. */
export function parseSpreadsheetDate(value: string, dayFirst = false): string | null {
  const text = value.trim()
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/)
  if (iso) return toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))

  const numeric = text.match(NUMERIC_DATE)
  if (numeric) {
    const [first, second, year] = numeric.slice(1).map(Number)
    return dayFirst ? toIsoDate(year, second, first) : toIsoDate(year, first, second)
  }

  // "Mar 3, 2026", "3 March 2026", "3-Mar-26"
  const words = text.toLowerCase().match(/[a-z]+|\d+/g) ?? []
  const month = words.findIndex((word) => /^[a-z]{3,}$/.test(word) && MONTHS.includes(word.slice(0, 3)))
  const numbers = words.filter((word) => /^\d+$/.test(word)).map(Number)
  if (month === -1 || numbers.length < 2) return null
  return toIsoDate(numbers[1], MONTHS.indexOf(words[month].slice(0, 3)) + 1, numbers[0])
}

/** "6", "every 6 weeks", "monthly", "42 days". Null when it can't be read. */
export function parseRepeatWeeks(value: string): number | null {
  const text = value.trim().toLowerCase()
  if (/^(every )?(other|second) week$|^bi-?weekly$|^fortnightly$/.test(text)) return 2
  if (/^(weekly|every week)$/.test(text)) return 1
  if (/^(monthly|every month)$/.test(text)) return 4
  const match = text.match(/^(?:every\s+)?(\d{1,3})\s*(weeks?|wks?|w|months?|mos?|days?|d)?$/)
  if (!match) return null
  const amount = Number(match[1])
  const unit = match[2] ?? 'w'
  const weeks = unit.startsWith('m')
    ? Math.round((amount * 52) / 12)
    : unit.startsWith('d')
      ? Math.round(amount / 7)
      : amount
  return weeks >= 1 && weeks <= 52 ? weeks : null
}
