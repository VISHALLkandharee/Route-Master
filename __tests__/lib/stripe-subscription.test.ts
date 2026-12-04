import type Stripe from 'stripe'
import { buildSubscriptionRow, toStoredSubscriptionStatus } from '@/lib/stripe-subscription'
import { hasProductAccess } from '@/lib/subscription-access'

const ALLOWED = ['trialing', 'active', 'past_due', 'cancelled', 'unpaid', 'incomplete']

describe('toStoredSubscriptionStatus', () => {
  it.each<Stripe.Subscription.Status>([
    'active', 'canceled', 'incomplete', 'incomplete_expired', 'past_due', 'paused', 'trialing', 'unpaid',
  ])('maps Stripe status %s to a value the database accepts', (status) => {
    expect(ALLOWED).toContain(toStoredSubscriptionStatus(status))
  })

  it('maps Stripe "canceled" to the stored "cancelled" spelling', () => {
    expect(toStoredSubscriptionStatus('canceled')).toBe('cancelled')
  })

  it.each<Stripe.Subscription.Status>(['canceled', 'incomplete_expired', 'paused', 'unpaid', 'incomplete'])(
    'does not grant product access for %s',
    (status) => {
      expect(hasProductAccess(toStoredSubscriptionStatus(status), null)).toBe(false)
    },
  )

  it.each<Stripe.Subscription.Status>(['active', 'past_due'])('keeps access for %s', (status) => {
    expect(hasProductAccess(toStoredSubscriptionStatus(status), null)).toBe(true)
  })
})

describe('buildSubscriptionRow', () => {
  function subscription(overrides: Partial<Stripe.Subscription> = {}, interval: 'month' | 'year' = 'month') {
    return {
      id: 'sub_1',
      status: 'active',
      currency: 'usd',
      cancel_at_period_end: false,
      canceled_at: null,
      trial_start: null,
      trial_end: null,
      items: {
        data: [{
          current_period_start: 1_780_000_000,
          current_period_end: 1_782_592_000,
          price: { id: 'price_1', product: 'prod_1', unit_amount: 1900, recurring: { interval } },
        }],
      },
      ...overrides,
    } as unknown as Stripe.Subscription
  }

  it('builds a row from the subscription item', () => {
    const row = buildSubscriptionRow(subscription(), 'user_1')
    expect(row).toMatchObject({
      user_id: 'user_1',
      stripe_subscription_id: 'sub_1',
      stripe_price_id: 'price_1',
      stripe_product_id: 'prod_1',
      billing_cycle: 'monthly',
      status: 'active',
      amount: 19,
      current_period_start: new Date(1_780_000_000 * 1000).toISOString(),
    })
  })

  it('derives the yearly cycle from the price interval', () => {
    expect(buildSubscriptionRow(subscription({}, 'year'), 'user_1').billing_cycle).toBe('yearly')
  })

  it('stores a cancelled subscription with its cancellation time', () => {
    const row = buildSubscriptionRow(subscription({ status: 'canceled', canceled_at: 1_781_000_000 }), 'user_1')
    expect(row.status).toBe('cancelled')
    expect(row.cancelled_at).toBe(new Date(1_781_000_000 * 1000).toISOString())
  })

  it('rejects a subscription without items', () => {
    const empty = subscription({ items: { data: [] } as unknown as Stripe.Subscription['items'] })
    expect(() => buildSubscriptionRow(empty, 'user_1')).toThrow('has no items')
  })
})
