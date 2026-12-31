import { NextRequest, NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import stripe from '@/lib/stripe'
import { getAppUrl } from '@/lib/app-url'
import { PLANS_NOT_OPEN, paymentsOpen } from '@/lib/payments-open'
import { hasOpenSubscription } from '@/lib/billing'
import { closeOpenCheckouts, listSubscriptions } from '@/lib/stripe-customer'

const CHECKOUT_FAILED = 'Could not start checkout. You have not been charged. Please try again.'

const supabaseAdmin = createAdminClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)

export async function POST(request: NextRequest) {
  const supabase = await createClient()

  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const priceId =
    typeof body === 'object' && body !== null && 'priceId' in body
      ? (body as { priceId?: unknown }).priceId
      : null
  const billingCycle =
    typeof body === 'object' && body !== null && 'billingCycle' in body
      ? (body as { billingCycle?: unknown }).billingCycle
      : null
  const expectedPriceId =
    billingCycle === 'monthly'
      ? process.env.NEXT_PUBLIC_STRIPE_MONTHLY_PRICE_ID
      : billingCycle === 'yearly'
        ? process.env.NEXT_PUBLIC_STRIPE_YEARLY_PRICE_ID
        : undefined

  if (!paymentsOpen()) {
    return NextResponse.json({ error: PLANS_NOT_OPEN }, { status: 409 })
  }

  if (typeof priceId !== 'string' || !expectedPriceId || priceId !== expectedPriceId) {
    return NextResponse.json({ error: 'Selected billing plan is invalid.' }, { status: 400 })
  }

  const { data: profile } = await supabase
    .from('users')
    .select('full_name, email, stripe_customer_id')
    .single()

  if (!profile) {
    return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  }

  // Without this catch a Stripe error became an empty 500 page, and the
  // Upgrade button did nothing.
  try {
    return await startCheckout(userData.user.id, profile, priceId, billingCycle as 'monthly' | 'yearly')
  } catch (error) {
    console.error('Could not start checkout:', error)
    return NextResponse.json({ error: CHECKOUT_FAILED }, { status: 502 })
  }
}

async function startCheckout(
  userId: string,
  profile: { full_name: string; email: string; stripe_customer_id: string | null },
  priceId: string,
  billingCycle: 'monthly' | 'yearly',
) {
  // Reuse existing Stripe customer or create a new one
  let customerId = profile.stripe_customer_id

  if (customerId) {
    await closeOpenCheckouts(customerId)
    // Ask Stripe, not our copy, so a late webhook can't lead to paying twice.
    const existing = await listSubscriptions(customerId)
    if (!existing) customerId = null // Stripe has no such customer: make a new one.
    if (existing && hasOpenSubscription(existing)) {
      return NextResponse.json(
        { error: 'You already have a subscription. Refresh this page to manage it, and contact support if you still see Upgrade.' },
        { status: 409 },
      )
    }
  }

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: profile.email,
      name: profile.full_name,
      metadata: { supabase_user_id: userId },
    })
    customerId = customer.id

    // Billing columns are writable only by the service role (see the
    // protect_billing_columns migration), so users cannot point their account
    // at another customer's Stripe billing portal.
    const { error: saveError } = await supabaseAdmin
      .from('users')
      .update({ stripe_customer_id: customerId })
      .eq('id', userId)
    if (saveError) {
      console.error('Could not save Stripe customer:', saveError.message)
      return NextResponse.json({ error: CHECKOUT_FAILED }, { status: 500 })
    }
  }

  const baseUrl = getAppUrl()

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${baseUrl}/dashboard/settings?billing=success`,
    cancel_url: `${baseUrl}/dashboard/settings?billing=cancelled`,
    metadata: {
      supabase_user_id: userId,
      billing_cycle: billingCycle,
    },
    subscription_data: {
      metadata: {
        supabase_user_id: userId,
      },
    },
  })

  return NextResponse.json({ url: session.url })
}
