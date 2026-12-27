import {
  clientsWithoutLastVisit,
  cycleDaysFor,
  distanceKm,
  dueLabel,
  findRebookingSuggestions,
  rebookingMessage,
  standingFor,
  type ClientForRebooking,
  type ClientVisitStats,
} from '@/lib/rebooking'
import { reviewRequestMessage, smsHref } from '@/lib/sms/link'

describe('reviewRequestMessage', () => {
  it('thanks the client by first name and includes the link', () => {
    expect(reviewRequestMessage('Sam Rivera', 'Paws on Wheels', ' https://g.page/r/abc/review ')).toBe(
      'Hi Sam, thanks for choosing Paws on Wheels today! If you were happy with the visit, a quick review would mean a lot: https://g.page/r/abc/review',
    )
  })
})

const TODAY = '2026-12-02'

function client(id: string, overrides: Partial<ClientForRebooking> = {}): ClientForRebooking {
  return {
    id,
    full_name: `Client ${id}`,
    phone: '+1 555 010 0000',
    service_type: 'pet_grooming',
    latitude: null,
    longitude: null,
    ...overrides,
  }
}

function stats(clientId: string, overrides: Partial<ClientVisitStats> = {}): ClientVisitStats {
  return {
    client_id: clientId,
    last_visit: '2026-10-01',
    next_visit: null,
    past_visits: 1,
    typical_gap_days: null,
    ...overrides,
  }
}

describe('cycleDaysFor', () => {
  it('uses the service default until a client has two visits', () => {
    expect(cycleDaysFor(client('a'), stats('a'))).toBe(42)
    expect(cycleDaysFor(client('a', { service_type: 'pool_cleaning' }), stats('a'))).toBe(7)
  })

  it("uses the client's own rhythm, within sensible bounds", () => {
    expect(cycleDaysFor(client('a'), stats('a', { past_visits: 3, typical_gap_days: 28 }))).toBe(28)
    expect(cycleDaysFor(client('a'), stats('a', { past_visits: 3, typical_gap_days: 2 }))).toBe(7)
    expect(cycleDaysFor(client('a'), stats('a', { past_visits: 3, typical_gap_days: 400 }))).toBe(120)
  })
})

describe('a client who was imported', () => {
  const unseen = (id: string, extra = {}) => stats(id, { last_visit: null, past_visits: 0, ...extra })

  it('is due from the saved last visit and rhythm', () => {
    const imported = client('a', { last_visit_on: '2026-11-01', repeat_weeks: 4 })
    const [suggestion] = findRebookingSuggestions([imported], [unseen('a')], TODAY, [])
    expect(suggestion).toMatchObject({ lastVisit: '2026-11-01', cycleDays: 28, daysOverdue: 3 })
  })

  it('uses a newer visit in Routemaster over the saved date', () => {
    const imported = client('a', { last_visit_on: '2026-09-01', repeat_weeks: 4 })
    expect(findRebookingSuggestions([imported], [stats('a', { last_visit: '2026-11-30' })], TODAY, [])).toEqual([])
  })

  it('is listed as unknown only with no visit, no booking and no date', () => {
    const all = [client('a'), client('b', { last_visit_on: '2026-11-01' }), client('c'), client('d')]
    const rows = [unseen('a'), unseen('b'), unseen('c', { next_visit: '2026-12-09' }), stats('d')]
    expect(clientsWithoutLastVisit(all, rows).map((c) => c.id)).toEqual(['a'])
  })
})

describe('findRebookingSuggestions', () => {
  it('suggests overdue clients with nothing booked', () => {
    const result = findRebookingSuggestions([client('a')], [stats('a')], TODAY, [])
    expect(result).toHaveLength(1)
    expect(result[0].daysOverdue).toBe(62 - 42)
  })

  it('skips clients who already have a visit booked', () => {
    const result = findRebookingSuggestions(
      [client('a')], [stats('a', { next_visit: '2026-12-10' })], TODAY, [],
    )
    expect(result).toEqual([])
  })

  it('skips clients who have never had a visit', () => {
    const result = findRebookingSuggestions([client('a')], [stats('a', { last_visit: null, past_visits: 0 })], TODAY, [])
    expect(result).toEqual([])
  })

  it('includes clients due in the next few days but not later', () => {
    const dueSoon = stats('a', { last_visit: '2026-10-23' }) // 40 days ago, due in 2
    const notYet = stats('b', { last_visit: '2026-11-01' }) // 31 days ago, due in 11
    const result = findRebookingSuggestions([client('a'), client('b')], [dueSoon, notYet], TODAY, [])
    expect(result.map((s) => s.client.id)).toEqual(['a'])
  })

  it('drops clients who lapsed long ago', () => {
    const result = findRebookingSuggestions([client('a')], [stats('a', { last_visit: '2026-01-01' })], TODAY, [])
    expect(result).toEqual([])
  })

  it("puts clients near today's route first, then the most overdue", () => {
    const stop = { latitude: 40.7128, longitude: -74.006 }
    const near = client('near', { latitude: 40.72, longitude: -74.0 })
    const far = client('far', { latitude: 41.5, longitude: -74.0 })
    const veryOverdue = client('overdue')
    const result = findRebookingSuggestions(
      [far, veryOverdue, near],
      [
        stats('far', { last_visit: '2026-10-10' }),
        stats('overdue', { last_visit: '2026-08-01' }),
        stats('near', { last_visit: '2026-10-15' }),
      ],
      TODAY,
      [stop],
    )
    expect(result.map((s) => s.client.id)).toEqual(['near', 'overdue', 'far'])
    expect(result[0].nearRoute).toBe(true)
    expect(result[2].nearRoute).toBe(false)
  })

  it('respects the limit', () => {
    const clients = ['a', 'b', 'c'].map((id) => client(id))
    const rows = ['a', 'b', 'c'].map((id) => stats(id))
    expect(findRebookingSuggestions(clients, rows, TODAY, [], 2)).toHaveLength(2)
  })
})

describe('distanceKm', () => {
  it('measures roughly the right distance', () => {
    // Lower Manhattan to the Brooklyn waterfront: about 1.6 km.
    const d = distanceKm({ latitude: 40.7128, longitude: -74.006 }, { latitude: 40.7003, longitude: -73.9967 })
    expect(d).toBeGreaterThan(1.4)
    expect(d).toBeLessThan(1.8)
  })
})

describe('rebookingMessage', () => {
  it('offers a same-day opening to clients near the route', () => {
    const [suggestion] = findRebookingSuggestions(
      [client('a', { full_name: 'Sam Rivera', latitude: 40.72, longitude: -74.0 })],
      [stats('a')],
      TODAY,
      [{ latitude: 40.7128, longitude: -74.006 }],
    )
    expect(rebookingMessage(suggestion, 'Paws on Wheels')).toBe(
      "Hi Sam, it's Paws on Wheels. I'll be in your area today and have an opening. Want me to fit in a groom? Reply with a time that works.",
    )
  })

  it('mentions how long it has been otherwise', () => {
    const [suggestion] = findRebookingSuggestions([client('a', { full_name: 'Sam' })], [stats('a')], TODAY, [])
    expect(rebookingMessage(suggestion, 'Paws on Wheels')).toContain('about 9 weeks since your last groom')
  })

  it("uses the pets' names", () => {
    const pets = ['Bella', 'Max'].map((name) => ({ name, deleted_at: null, created_at: '2026-01-01' }))
    const [suggestion] = findRebookingSuggestions(
      [client('a', { full_name: 'Sam', service_type: 'other', pets })],
      [stats('a')],
      TODAY,
      [],
    )
    expect(rebookingMessage(suggestion, 'Paws on Wheels')).toContain("weeks since Bella and Max's last groom")
    expect(rebookingMessage({ ...suggestion, nearRoute: true }, 'Paws')).toContain('fit in a groom for Bella and Max?')
  })
})

describe('smsHref', () => {
  it('builds a link that keeps the international prefix', () => {
    expect(smsHref('+1 (555) 010-0000', 'Hi & bye')).toBe('sms:+15550100000?&body=Hi%20%26%20bye')
  })

  it('rejects numbers that are not phone numbers', () => {
    expect(smsHref('12', 'Hi')).toBeNull()
  })
})

describe('standingFor', () => {
  it('shows the next booking first', () => {
    expect(standingFor(client('a'), stats('a', { next_visit: '2026-12-09' }), TODAY)).toEqual({ kind: 'booked', date: '2026-12-09' })
  })
  it('says how overdue a client is', () => {
    const standing = standingFor(client('a'), stats('a', { last_visit: '2026-10-13' }), TODAY)
    expect(standing).toEqual({ kind: 'due', daysOverdue: 8 })
  })
  it('gives the due date when it is still far off', () => {
    expect(standingFor(client('a', { repeat_weeks: 4 }), stats('a', { last_visit: '2026-11-25' }), TODAY)).toEqual({ kind: 'later', date: '2026-12-23' })
  })
  it('uses the saved date for a client with no visits yet', () => {
    expect(standingFor(client('a', { last_visit_on: '2026-10-21' }), undefined, TODAY)).toEqual({ kind: 'due', daysOverdue: 0 })
  })
  it('says nothing without a last visit', () => {
    expect(standingFor(client('a'), stats('a', { last_visit: null }), TODAY)).toBeNull()
  })
})

describe('dueLabel', () => {
  it('reads as plain words', () => {
    expect([dueLabel(-1), dueLabel(0), dueLabel(1), dueLabel(8)]).toEqual(['Due in 1 day', 'Due today', '1 day overdue', '8 days overdue'])
  })
})
