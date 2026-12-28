import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { keepOfflineDayOnlyFor, OFFLINE_DAY_KEY, offlineStops, saveOfflineDay, type OfflineJob } from '@/lib/offline-day'
import type { Pet } from '@/lib/pets'

const pet = (values: Partial<Pet>): Pet => ({
  id: 'p1', name: 'Rex', breed: null, size: null, may_bite: false, care_notes: null,
  rabies_expires_on: null, deleted_at: null, created_at: '2026-01-01', ...values,
})
const job = (values: Partial<OfflineJob>): OfflineJob => ({
  scheduled_date: '2026-12-28', scheduled_time: '13:45:00', status: 'pending', address: '1 Main St', notes: null,
  pet_ids: null, client: { full_name: 'Ann Park', phone: '(602) 555-0101', notes: ' Gate 4411 ', pets: [] }, ...values,
})

describe('offlineStops', () => {
  it('keeps what a groomer needs at the door, and leaves out cancelled visits', () => {
    const stops = offlineStops([
      job({ client: { full_name: 'Ann Park', phone: '(602) 555-0101', notes: ' Gate 4411 ', pets: [pet({ may_bite: true }), pet({ id: 'p2', deleted_at: 'x' })] } }),
      job({ status: 'cancelled' }),
    ])
    expect(stops).toHaveLength(1)
    expect(stops[0]).toMatchObject({
      time: '1:45 PM', name: 'Ann Park', clientNotes: 'Gate 4411', done: false,
      pets: [{ text: 'Rex', warnings: ['May bite'], notes: '' }],
    })
    expect(stops[0].call).toMatch(/^tel:/)
  })

  it('survives a visit without a client or a usable phone number', () => {
    expect(offlineStops([job({ client: null })])[0]).toMatchObject({ name: 'Client', call: null, pets: [] })
  })
})

describe('the saved copy', () => {
  const store = new Map<string, string>()
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  beforeEach(() => {
    store.clear()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
      },
    })
    saveOfflineDay({ userId: 'a', savedAt: '2026-12-28T08:00:00Z', stops: [] })
  })
  afterAll(() => {
    if (real) Object.defineProperty(globalThis, 'localStorage', real)
    else delete (globalThis as { localStorage?: unknown }).localStorage
  })

  it('stays for the same user, and goes on sign-out or for anyone else', () => {
    keepOfflineDayOnlyFor('a')
    expect(store.has(OFFLINE_DAY_KEY)).toBe(true)
    keepOfflineDayOnlyFor('b')
    expect(store.has(OFFLINE_DAY_KEY)).toBe(false)

    saveOfflineDay({ userId: 'a', savedAt: '2026-12-28T08:00:00Z', stops: [] })
    keepOfflineDayOnlyFor(null)
    expect(store.has(OFFLINE_DAY_KEY)).toBe(false)
  })

  it('goes when it cannot be read', () => {
    store.set(OFFLINE_DAY_KEY, '{broken')
    keepOfflineDayOnlyFor('a')
    expect(store.has(OFFLINE_DAY_KEY)).toBe(false)
  })

  it('is read under the same name by the offline page', () => {
    expect(readFileSync('public/offline.html', 'utf8')).toContain(`"${OFFLINE_DAY_KEY}"`)
  })
})

describe('the worker', () => {
  type Handler = (event: Record<string, unknown>) => void
  const load = (fetch: () => Promise<unknown>, saved: unknown) => {
    const handlers: Record<string, Handler> = {}
    runInNewContext(readFileSync('public/sw.js', 'utf8'), {
      self: { addEventListener: (name: string, handler: Handler) => { handlers[name] = handler } },
      caches: { match: async () => saved },
      fetch,
    })
    return (mode: string) => {
      let answer: Promise<unknown> | undefined
      handlers.fetch({ request: { mode }, respondWith: (value: Promise<unknown>) => { answer = value } })
      return answer
    }
  }

  it('shows the real page with signal and the offline page without', async () => {
    await expect(load(async () => 'real', 'offline')('navigate')).resolves.toBe('real')
    await expect(load(async () => { throw new Error('no signal') }, 'offline')('navigate')).resolves.toBe('offline')
  })

  it('leaves everything but page loads alone', () => {
    expect(load(async () => 'real', 'offline')('cors')).toBeUndefined()
  })
})
