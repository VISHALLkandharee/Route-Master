import type Stripe from 'stripe'
import stripe from '@/lib/stripe'

/**
 * True when Stripe doesn't know the object. A customer saved while Stripe was
 * in test mode does not exist for the live keys, and the other way round.
 */
export function isMissingInStripe(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === 'resource_missing'
}

/** Every subscription this customer ever had, or null when Stripe has no such customer. */
export async function listSubscriptions(
  customerId: string,
): Promise<Stripe.Subscription[] | null> {
  try {
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 100,
    })
    return subscriptions.data
  } catch (error) {
    if (isMissingInStripe(error)) return null
    throw error
  }
}

/**
 * Close payment pages this customer opened earlier and never finished, so a
 * forgotten tab can't be paid as a second subscription. Call this before
 * reading the subscriptions: a page paid in this very moment can't be closed
 * any more, and its subscription then shows up in that list.
 */
export async function closeOpenCheckouts(customerId: string): Promise<void> {
  let open: Stripe.Checkout.Session[]
  try {
    const sessions = await stripe.checkout.sessions.list({
      customer: customerId,
      status: 'open',
      limit: 100,
    })
    open = sessions.data
  } catch (error) {
    if (isMissingInStripe(error)) return
    throw error
  }

  for (const session of open) {
    try {
      await stripe.checkout.sessions.expire(session.id)
    } catch (error) {
      console.error(`Could not close checkout ${session.id}:`, error)
    }
  }
}
