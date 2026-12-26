import { billingAction, hasOpenSubscription } from '@/lib/billing'

describe('billingAction', () => {
  it.each([
    ['active', 'manage'],
    ['trialing', 'manage'],
    ['past_due', 'fix_payment'],
    ['unpaid', 'fix_payment'],
    ['trial', 'subscribe'],
    ['cancelled', 'subscribe'],
    ['incomplete', 'subscribe'],
    [undefined, 'subscribe'],
  ])('%s -> %s', (status, action) => {
    expect(billingAction(status)).toBe(action)
  })
})

describe('hasOpenSubscription', () => {
  it.each(['active', 'trialing', 'past_due', 'unpaid', 'paused'] as const)(
    'blocks a second checkout while one is %s',
    (status) => expect(hasOpenSubscription([{ status: 'canceled' }, { status }])).toBe(true),
  )

  it('allows checkout when every earlier subscription ended', () => {
    expect(hasOpenSubscription([])).toBe(false)
    expect(hasOpenSubscription([{ status: 'canceled' }, { status: 'incomplete_expired' }, { status: 'incomplete' }])).toBe(false)
  })
})
