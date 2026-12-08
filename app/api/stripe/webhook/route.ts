import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import stripe from '@/lib/stripe'
import Stripe from 'stripe'
import { buildSubscriptionRow } from '@/lib/stripe-subscription'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)

function customerId(customer: string | Stripe.Customer | Stripe.DeletedCustomer) {
  return typeof customer === 'string' ? customer : customer.id
}

/** Find the Routemaster user that owns a subscription. */
async function resolveUserId(subscription: Stripe.Subscription): Promise<string | null> {
  const fromMetadata = subscription.metadata?.supabase_user_id
  if (fromMetadata) return fromMetadata

  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('stripe_customer_id', customerId(subscription.customer))
    .maybeSingle()
  if (error) throw new Error(`User lookup failed: ${error.message}`)
  return data?.id ?? null
}

/**
 * Write the subscription's current state. Upserting the whole row (instead of
 * updating an existing one) keeps this correct even when Stripe delivers
 * "updated" before "checkout.session.completed", which it may do.
 */
async function syncSubscription(subscription: Stripe.Subscription, fallbackUserId?: string) {
  const userId = (await resolveUserId(subscription)) ?? fallbackUserId
  if (!userId) {
    console.error(`No user found for Stripe subscription ${subscription.id}`)
    return
  }

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .upsert(buildSubscriptionRow(subscription, userId), { onConflict: 'stripe_subscription_id' })
  // 23503: the user was deleted (account deletion cancels the subscription,
  // which sends this event afterwards). Nothing is left to update.
  if (error?.code === '23503') {
    console.info(`Skipping subscription ${subscription.id}: its user no longer exists.`)
    return
  }
  // Throwing returns a 500, so Stripe retries instead of the change being lost.
  if (error) throw new Error(`Subscription sync failed: ${error.message}`)
}

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'No signature' }, { status: 400 })
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.error('STRIPE_WEBHOOK_SECRET is not set')
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    )
  } catch (err) {
    console.error('Webhook signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.mode !== 'subscription' || !session.subscription) break

        const subscription = await stripe.subscriptions.retrieve(
          typeof session.subscription === 'string' ? session.subscription : session.subscription.id,
          { expand: ['items.data.price'] },
        )
        await syncSubscription(subscription, session.metadata?.supabase_user_id)
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        await syncSubscription(event.data.object as Stripe.Subscription)
        break
      }

      case 'invoice.payment_failed': {
        // Access changes arrive through customer.subscription.updated. Here we
        // only record the failure so Settings can explain it.
        const invoice = event.data.object as Stripe.Invoice
        const subscription = invoice.parent?.subscription_details?.subscription
        const subscriptionId = typeof subscription === 'string' ? subscription : subscription?.id
        if (!subscriptionId) break

        const { error } = await supabaseAdmin
          .from('subscriptions')
          .update({ last_payment_error: 'Payment failed' })
          .eq('stripe_subscription_id', subscriptionId)
        if (error) throw new Error(`Payment failure update failed: ${error.message}`)
        break
      }

      default:
        break
    }
  } catch (error) {
    console.error('Webhook handler error:', error)
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    )
  }

  return NextResponse.json({ received: true })
}
