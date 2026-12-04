import type Stripe from 'stripe'

/** Subscription statuses accepted by the subscriptions/users CHECK constraints. */
export type StoredSubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'cancelled'
  | 'unpaid'
  | 'incomplete'

/**
 * Stripe spells "canceled" with one L and has statuses the database does not
 * store. Writing those raw values fails the CHECK constraint, so every Stripe
 * status is mapped to a stored status that grants the same access.
 */
export function toStoredSubscriptionStatus(
  status: Stripe.Subscription.Status,
): StoredSubscriptionStatus {
  switch (status) {
    case 'active':
    case 'trialing':
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
      return status
    case 'canceled':
    case 'incomplete_expired':
      return 'cancelled'
    case 'paused':
      // A paused subscription collects no payment, so it must not grant access.
      return 'unpaid'
    default:
      return 'unpaid'
  }
}

function toIso(seconds: number | null | undefined): string | null {
  return typeof seconds === 'number' ? new Date(seconds * 1000).toISOString() : null
}

/** Build the subscriptions row for a Stripe subscription owned by userId. */
export function buildSubscriptionRow(subscription: Stripe.Subscription, userId: string) {
  const item = subscription.items.data[0]
  if (!item) throw new Error(`Subscription ${subscription.id} has no items.`)

  const price = item.price
  const product = typeof price.product === 'string' ? price.product : price.product.id
  const periodStart = toIso(item.current_period_start)
  const periodEnd = toIso(item.current_period_end)
  if (!periodStart || !periodEnd) {
    throw new Error(`Subscription ${subscription.id} has no billing period.`)
  }

  return {
    user_id: userId,
    stripe_subscription_id: subscription.id,
    stripe_price_id: price.id,
    stripe_product_id: product,
    plan_name: 'starter' as const,
    billing_cycle: price.recurring?.interval === 'year' ? ('yearly' as const) : ('monthly' as const),
    status: toStoredSubscriptionStatus(subscription.status),
    amount: (price.unit_amount ?? 0) / 100,
    currency: subscription.currency,
    current_period_start: periodStart,
    current_period_end: periodEnd,
    cancel_at_period_end: subscription.cancel_at_period_end,
    cancelled_at: toIso(subscription.canceled_at),
    trial_start: toIso(subscription.trial_start),
    trial_end: toIso(subscription.trial_end),
  }
}
