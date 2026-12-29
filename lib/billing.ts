import type Stripe from 'stripe'
import type { StoredSubscriptionStatus } from '@/lib/stripe-subscription'

/**
 * What Settings offers for a stored subscription status:
 * - manage: a subscription exists and is paid up
 * - fix_payment: a subscription exists but its payment failed. The card is
 *   changed in the billing portal; a new checkout would add a second
 *   subscription next to the unpaid one.
 * - subscribe: nothing is being billed
 */
export type BillingAction = 'manage' | 'fix_payment' | 'subscribe'

export function billingAction(status: string | null | undefined): BillingAction {
  if (status === 'active' || status === 'trialing') return 'manage'
  if (status === 'past_due' || status === 'unpaid') return 'fix_payment'
  return 'subscribe'
}

// Statuses in which Stripe can still bill the customer for the subscription.
const OPEN_STATUSES = new Set<Stripe.Subscription.Status>([
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'paused',
])

export function hasOpenSubscription(
  subscriptions: Pick<Stripe.Subscription, 'status'>[],
): boolean {
  return subscriptions.some((subscription) => OPEN_STATUSES.has(subscription.status))
}

/**
 * The status that decides what a person can do when they have had more than one
 * subscription, for example an ended one and the one that replaced it. A
 * message about the old one must not close access that the new one pays for.
 */
const STRONGEST_FIRST: StoredSubscriptionStatus[] = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'incomplete',
  'cancelled',
]

export function strongestStatus(statuses: string[]): StoredSubscriptionStatus | null {
  return STRONGEST_FIRST.find((status) => statuses.includes(status)) ?? null
}
