import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import stripe from '@/lib/stripe'
import Stripe from 'stripe'
import { strongestStatus } from '@/lib/billing'
import { isMissingInStripe } from '@/lib/stripe-customer'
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
 * Every write to a subscription row copies that row's status to the user (see
 * the subscriptions_sync_status trigger). Someone who came back after
 * cancelling has two rows, so set the user's status from all of them.
 */
async function settleUserStatus(userId: string) {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('status')
    .eq('user_id', userId)
  if (error) throw new Error(`Subscription lookup failed: ${error.message}`)

  const status = strongestStatus(data.map((row) => row.status))
  if (!status) return
  const { error: updateError } = await supabaseAdmin
    .from('users')
    .update({ subscription_status: status })
    .eq('id', userId)
    .neq('subscription_status', status)
  if (updateError) throw new Error(`User status update failed: ${updateError.message}`)
}

/**
 * Write the subscription as Stripe has it now. Stripe can deliver messages late
 * or in the wrong order, so a message only says which subscription changed: its
 * own copy may be older than what we already stored. That copy is used only when
 * Stripe has erased the subscription, as ending a test simulation does.
 */
async function syncSubscription(
  subscriptionId: string,
  { copy, fallbackUserId }: { copy?: Stripe.Subscription; fallbackUserId?: string },
) {
  let subscription: Stripe.Subscription
  try {
    subscription = await stripe.subscriptions.retrieve(subscriptionId, {
      expand: ['items.data.price'],
    })
  } catch (error) {
    if (!copy || !isMissingInStripe(error)) throw error
    subscription = copy
  }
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
  await settleUserStatus(userId)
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

        await syncSubscription(
          typeof session.subscription === 'string' ? session.subscription : session.subscription.id,
          { fallbackUserId: session.metadata?.supabase_user_id },
        )
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const copy = event.data.object as Stripe.Subscription
        await syncSubscription(copy.id, { copy })
        break
      }

      case 'invoice.payment_failed': {
        // Access changes arrive through customer.subscription.updated. Here we
        // only record the failure so Settings can explain it.
        const invoice = event.data.object as Stripe.Invoice
        const subscription = invoice.parent?.subscription_details?.subscription
        const subscriptionId = typeof subscription === 'string' ? subscription : subscription?.id
        if (!subscriptionId) break

        const { data, error } = await supabaseAdmin
          .from('subscriptions')
          .update({ last_payment_error: 'Payment failed' })
          .eq('stripe_subscription_id', subscriptionId)
          .select('user_id')
        if (error) throw new Error(`Payment failure update failed: ${error.message}`)
        if (data[0]) await settleUserStatus(data[0].user_id)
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
