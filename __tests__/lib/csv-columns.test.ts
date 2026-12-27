import { parseClientFile } from '@/lib/client-csv'
import {
  detectDelimiter,
  fieldForHeader,
  isDayFirst,
  parseRepeatWeeks,
  parseSpreadsheetDate,
} from '@/lib/csv-columns'

describe('fieldForHeader', () => {
  it('knows the names people use, whatever the case and spacing', () => {
    expect(['Name', 'Client Name', 'MOBILE', 'Cell Phone', 'Street Address', 'Zip Code', 'Dog Name', 'Last Appt'].map(fieldForHeader))
      .toEqual(['full_name', 'full_name', 'phone', 'phone', 'address', 'zip', 'pet_name', 'last_visit'])
    expect(fieldForHeader('Favourite colour')).toBeNull()
  })
})

describe('parseSpreadsheetDate', () => {
  it('reads the usual ways to write a date', () => {
    for (const text of ['2026-03-04', '3/4/2026', '03-04-26', 'Mar 4, 2026', '4 March 2026', '4-Mar-26', '2026-03-04 10:30']) {
      expect([text, parseSpreadsheetDate(text)]).toEqual([text, '2026-03-04'])
    }
  })

  it('uses day-first only when the column proves it', () => {
    expect(isDayFirst(['03/04/2026', '25/12/2026'])).toBe(true)
    expect(isDayFirst(['03/04/2026', '12/25/2026'])).toBe(false)
    expect(parseSpreadsheetDate('03/04/2026', true)).toBe('2026-04-03')
  })

  it('refuses what is not a real date instead of guessing', () => {
    for (const text of ['', 'soon', '13/13/2026', '2/30/2026', '45500', 'March']) {
      expect([text, parseSpreadsheetDate(text)]).toEqual([text, null])
    }
  })
})

describe('parseRepeatWeeks', () => {
  it('reads numbers and words', () => {
    expect(['6', 'Every 6 weeks', '6 wks', 'monthly', 'Bi-weekly', '42 days', '2 months', 'every week'].map(parseRepeatWeeks))
      .toEqual([6, 6, 6, 4, 2, 6, 9, 1])
    expect(['', 'sometimes', '0', '90'].map(parseRepeatWeeks)).toEqual([null, null, null, null])
  })
})

describe('parseClientFile', () => {
  it('imports a plain "Name, Phone, Address" file with the business type', () => {
    const { rows, ignoredColumns } = parseClientFile(
      'Name,Phone,Address,Last Visit,Frequency,Colour\nMaria Lopez,602 555 0101,1221 N Central Ave,11/15/2026,6 weeks,red\n',
      { defaultServiceType: 'pet_grooming', today: '2026-12-28' },
    )
    expect(rows[0].errors).toEqual([])
    expect(rows[0].client).toMatchObject({
      full_name: 'Maria Lopez',
      service_type: 'pet_grooming',
      preferred_contact: 'none',
      last_visit_on: '2026-11-15',
      repeat_weeks: 6,
    })
    expect(ignoredColumns).toEqual(['Colour'])
  })

  it('joins split names and addresses, and falls back to a second phone column', () => {
    const { rows } = parseClientFile(
      'First Name,Last Name,Home Phone,Mobile,Street,City,State,Zip\nMaria,Lopez,,6025550101,1221 N Central Ave,Phoenix,AZ,85004',
    )
    expect(rows[0].client).toMatchObject({
      full_name: 'Maria Lopez',
      phone: '6025550101',
      address: '1221 N Central Ave, Phoenix, AZ 85004',
    })
  })

  it('keeps the client when only the date or rhythm is unreadable', () => {
    const { rows } = parseClientFile(
      'name,phone,address,last visit,frequency\nMaria,6025550101,1221 N Central Ave,last spring,sometimes\nTom,6025550102,455 N Galvin,2027-05-01,',
      { today: '2026-12-28' },
    )
    expect(rows[0].client?.last_visit_on).toBeNull()
    expect(rows[0].warnings).toHaveLength(2)
    expect(rows[1].client?.last_visit_on).toBeNull()
    expect(rows[1].warnings[0]).toContain('in the future')
  })

  it('reads semicolon files and ignores the empty columns Excel adds', () => {
    expect(detectDelimiter('"a,b";c')).toBe(';')
    const { rows } = parseClientFile('Name;Phone;Address;;\nMaria;6025550101;1221 N Central Ave, Phoenix;;\n')
    expect(rows[0].client?.address).toBe('1221 N Central Ave, Phoenix')
  })

  it('says which columns the file has when one is missing', () => {
    expect(() => parseClientFile('Name,Address\nMaria,1221 N Central')).toThrow(
      'Missing required column: phone. Your file has: Name, Address.',
    )
  })
})
