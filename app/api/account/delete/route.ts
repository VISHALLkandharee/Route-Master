import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createAdmin } from '@supabase/supabase-js'
import stripe from '@/lib/stripe'
import { closeOpenCheckouts, listSubscriptions } from '@/lib/stripe-customer'

const supabaseAdmin = createAdmin(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)

const ENDED_STATUSES = new Set(['canceled', 'incomplete_expired'])

export async function DELETE() {
  const supabase = await createClient()

  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = userData.user.id

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('users')
    .select('stripe_customer_id')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) {
    return NextResponse.json({ error: 'Could not load your account. Please try again.' }, { status: 500 })
  }

  // Stop billing before removing the account. Otherwise Stripe keeps charging
  // a customer who can no longer sign in to cancel.
  if (profile?.stripe_customer_id) {
    try {
      await closeOpenCheckouts(profile.stripe_customer_id)
      const subscriptions = (await listSubscriptions(profile.stripe_customer_id)) ?? []
      for (const subscription of subscriptions) {
        if (!ENDED_STATUSES.has(subscription.status)) {
          await stripe.subscriptions.cancel(subscription.id)
        }
      }
    } catch (error) {
      console.error('Could not cancel subscription during account deletion:', error)
      return NextResponse.json(
        { error: 'We could not cancel your subscription, so your account was not deleted. Please try again or contact support.' },
        { status: 502 },
      )
    }
  }

  // Delete from our users table first (cascades to all related data)
  const { error: deleteError } = await supabaseAdmin.from('users').delete().eq('id', userId)
  if (deleteError) {
    return NextResponse.json({ error: 'Could not delete your data. Please try again.' }, { status: 500 })
  }

  // Delete the auth user itself
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
