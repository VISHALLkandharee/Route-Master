import { MAX_PETS_PER_CLIENT, petsFromCells, type PetInput } from '@/lib/pets'
import {
  detectDelimiter,
  fieldForHeader,
  isDayFirst,
  parseRepeatWeeks,
  parseSpreadsheetDate,
  type CsvField,
} from '@/lib/csv-columns'

export const MAX_CLIENT_IMPORT_ROWS = 100
export const MAX_CLIENT_IMPORT_BYTES = 1024 * 1024

export type ImportedClient = {
  full_name: string
  phone: string
  address: string
  email: string | null
  service_type: 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other'
  preferred_contact: 'sms' | 'call' | 'none'
  notes: string | null
  last_visit_on: string | null
  repeat_weeks: number | null
  pets: PetInput[]
}

export type ClientCsvRow = {
  rowNumber: number
  client: ImportedClient | null
  errors: string[]
  /** Imported anyway, without the part that could not be read. */
  warnings: string[]
}

const SERVICE_TYPES = new Set(['pet_grooming', 'pool_cleaning', 'auto_detailing', 'other'])
const CONTACT_PREFERENCES = new Set(['sms', 'call', 'none'])

function parseCsvRecords(input: string, delimiter: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const records: string[][] = []
  let record: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
      continue
    }

    if (char === '"' && field.length === 0) {
      quoted = true
    } else if (char === delimiter) {
      record.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      record.push(field)
      if (record.some((value) => value.trim() !== '')) records.push(record)
      record = []
      field = ''
    } else {
      field += char
    }
  }

  if (quoted) throw new Error('CSV contains an unclosed quoted field.')
  record.push(field)
  if (record.some((value) => value.trim() !== '')) records.push(record)
  return records
}

export interface ClientCsvOptions {
  /** Used when the file has no service_type for a client. */
  defaultServiceType?: ImportedClient['service_type']
  /** yyyy-MM-dd, to catch last visits in the future. */
  today?: string
}

export interface ClientCsvResult {
  rows: ClientCsvRow[]
  /** Columns that were not used, by their name in the file. */
  ignoredColumns: string[]
}

const CONTACT_WORDS: Record<string, ImportedClient['preferred_contact']> = {
  text: 'sms',
  text_message: 'sms',
  phone: 'call',
  phone_call: 'call',
}

const asKey = (value: string) => value.trim().toLowerCase().replace(/[\s-]+/g, '_')

export function parseClientFile(input: string, options: ClientCsvOptions = {}): ClientCsvResult {
  const records = parseCsvRecords(input, detectDelimiter(input))
  if (records.length === 0) throw new Error('The CSV file is empty.')

  // Excel often adds empty columns at the end. Drop those; an unnamed column
  // that holds something is still an error.
  const width = Math.max(
    ...records.map((record) => record.reduce((last, value, index) => (value.trim() ? index + 1 : last), 0)),
  )
  const headers = records[0].slice(0, width).map((header) => header.trim())
  if (headers.some((header) => !header)) throw new Error('Every CSV column needs a header.')
  const keys = headers.map((header) => header.toLowerCase())
  const duplicateHeader = keys.find((header, index) => keys.indexOf(header) !== index)
  if (duplicateHeader) throw new Error(`The CSV has a duplicate "${duplicateHeader}" column.`)

  const fields = headers.map(fieldForHeader)
  const has = (field: CsvField) => fields.includes(field)
  const missing = [
    ...(has('full_name') || has('first_name') || has('last_name') ? [] : ['full_name']),
    ...(has('phone') ? [] : ['phone']),
    ...(has('address') ? [] : ['address']),
  ]
  if (missing.length) {
    throw new Error(
      `Missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Your file has: ${headers.join(', ')}.`,
    )
  }

  if (records.length - 1 > MAX_CLIENT_IMPORT_ROWS) {
    throw new Error(`Import up to ${MAX_CLIENT_IMPORT_ROWS} clients at a time.`)
  }

  // With both "Phone" and "Mobile", the first one that is filled in counts.
  const cell = (values: string[], field: CsvField) => {
    for (const [index, name] of fields.entries()) {
      const value = name === field ? (values[index] ?? '').trim() : ''
      if (value) return value
    }
    return ''
  }

  const body = records.slice(1)
  const dayFirst = isDayFirst(body.map((values) => cell(values, 'last_visit')))

  const rows = body.map((values, index): ClientCsvRow => {
    const fullName =
      cell(values, 'full_name') ||
      [cell(values, 'first_name'), cell(values, 'last_name')].filter(Boolean).join(' ')
    const phone = cell(values, 'phone')
    const street = cell(values, 'address')
    const region = [cell(values, 'state'), cell(values, 'zip')].filter(Boolean).join(' ')
    // City, state and zip only complete a street address; alone they are not one.
    const address = street
      ? [street, cell(values, 'address_2'), cell(values, 'city'), region].filter(Boolean).join(', ')
      : ''
    const email = cell(values, 'email')
    const serviceType = asKey(cell(values, 'service_type')) || options.defaultServiceType || 'other'
    const contact = asKey(cell(values, 'preferred_contact')) || 'none'
    const preferredContact = CONTACT_WORDS[contact] ?? contact
    const extra = values.slice(width).some((value) => value.trim())
    const errors: string[] = extra
      ? [`Expected ${width} columns but found ${values.length}`]
      : []
    const warnings: string[] = []

    const pets = petsFromCells(cell(values, 'pet_name'), cell(values, 'pet_breed'))
    if (pets.some((pet) => pet.name.length > 60 || (pet.breed?.length ?? 0) > 80)) {
      errors.push('Pet name or breed is too long')
    }
    if (pets.length > MAX_PETS_PER_CLIENT) errors.push(`Up to ${MAX_PETS_PER_CLIENT} pets per client`)

    if (fullName.length < 2) errors.push('Name must be at least 2 characters')
    if (phone.replace(/\D/g, '').length < 7) errors.push('Phone number must contain at least 7 digits')
    if (address.length < 5) errors.push('Address must be at least 5 characters')
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Email is invalid')
    if (!SERVICE_TYPES.has(serviceType)) errors.push('Service type is invalid')
    if (!CONTACT_PREFERENCES.has(preferredContact)) errors.push('Contact preference must be sms, call, or none')

    // A date we can't read should not keep a client out. Import without it.
    const lastVisitText = cell(values, 'last_visit')
    let lastVisit = lastVisitText ? parseSpreadsheetDate(lastVisitText, dayFirst) : null
    if (lastVisitText && !lastVisit) warnings.push(`Last visit "${lastVisitText}" can't be read`)
    if (lastVisit && options.today && lastVisit > options.today) {
      warnings.push(`Last visit "${lastVisitText}" is in the future`)
      lastVisit = null
    }
    const repeatText = cell(values, 'repeat_weeks')
    const repeatWeeks = repeatText ? parseRepeatWeeks(repeatText) : null
    if (repeatText && !repeatWeeks) warnings.push(`How often "${repeatText}" can't be read`)

    return {
      rowNumber: index + 2,
      errors,
      warnings,
      client: errors.length
        ? null
        : {
            full_name: fullName,
            phone,
            address,
            email: email || null,
            service_type: serviceType as ImportedClient['service_type'],
            preferred_contact: preferredContact as ImportedClient['preferred_contact'],
            notes: cell(values, 'notes') || null,
            last_visit_on: lastVisit,
            repeat_weeks: repeatWeeks,
            pets,
          },
    }
  })

  return { rows, ignoredColumns: headers.filter((_, index) => !fields[index]) }
}

export function parseClientCsv(input: string, options?: ClientCsvOptions): ClientCsvRow[] {
  return parseClientFile(input, options).rows
}

export function normalizeClientEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

export function normalizeClientPhone(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '')
}
