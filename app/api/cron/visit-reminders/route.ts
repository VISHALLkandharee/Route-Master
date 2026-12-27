import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendEmail } from '@/lib/email/sender'
import { visitReminderEmail } from '@/lib/email/templates'
import { petsForVisit, type Pet } from '@/lib/pets'
import { tomorrowIn } from '@/lib/reminders'
import { hasProductAccess } from '@/lib/subscription-access'

// Schedule (vercel.json): once a day at 21:00 UTC, afternoon in every US time
// zone, so "tomorrow" is the next day there and clients still have time to reply.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Resend's free plan allows 100 emails a day for the whole app. This leaves
 * room for the morning agenda. Clients past the limit show as not reminded on
 * the groomer's dashboard, so they can still be texted. Raise it with the plan.
 */
const MAX_PER_RUN = 80
const MAX_PER_GROOMER = 25
/** Resend refuses bursts, so sends are spaced out. */
const PAUSE_MS = 250

type UserRow = {
  id: string
  full_name: string
  email: string
  business_name: string | null
  timezone: string | null
  subscription_status: string
  trial_ends_at: string
}

type VisitRow = {
  id: string
  scheduled_date: string
  scheduled_time: string
  latest_start_time: string | null
  pet_ids: string[] | null
  client: { full_name: string; email: string; pets: Pet[] }
}

export async function GET(request: NextRequest) {
  // Vercel Cron sends "Authorization: Bearer <CRON_SECRET>" automatically.
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const dryRun = request.nextUrl.searchParams.get('dry') === '1'

  // Service-role client: reads all users, bypasses RLS. Server-only, never expose.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  // Off until the groomer turns it on: this writes to their clients.
  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('id, full_name, email, business_name, timezone, subscription_status, trial_ends_at')
    .eq('notification_preferences->>client_reminder_emails', 'true')
    .order('id')
    .limit(1000)
  if (usersError) {
    console.error('[cron:visit-reminders] users query failed:', usersError.message)
    return NextResponse.json({ error: usersError.message }, { status: 500 })
  }

  const result = { groomers: 0, sent: 0, failed: 0, leftOver: 0, dryRun }
  let stopped = false

  for (const user of (users ?? []) as UserRow[]) {
    if (!hasProductAccess(user.subscription_status, user.trial_ends_at)) continue
    result.groomers++

    const { data, error } = await supabase
      .from('jobs')
      .select(
        'id, scheduled_date, scheduled_time, latest_start_time, pet_ids, client:clients!inner(full_name, email, pets(*))',
      )
      .eq('user_id', user.id)
      .eq('scheduled_date', tomorrowIn(user.timezone))
      .eq('status', 'pending')
      .is('deleted_at', null)
      .is('reminder_emailed_at', null)
      .not('client.email', 'is', null)
      .neq('client.email', '')
      .neq('client.preferred_contact', 'none')
      .is('client.deleted_at', null)
      .order('scheduled_time')
    if (error) {
      console.error(`[cron:visit-reminders] visits query failed for ${user.id}:`, error.message)
      result.failed++
      continue
    }

    const visits = data as unknown as VisitRow[]
    for (const [index, visit] of visits.entries()) {
      if (stopped || index >= MAX_PER_GROOMER || result.sent >= MAX_PER_RUN) {
        result.leftOver++
        continue
      }
      if (dryRun) {
        result.sent++
        continue
      }

      // Claimed before sending: if two runs overlap, only one gets the visit.
      const { data: claimed, error: claimError } = await supabase
        .from('jobs')
        .update({ reminder_emailed_at: new Date().toISOString() })
        .eq('id', visit.id)
        .is('reminder_emailed_at', null)
        .select('id')
      if (claimError) {
        console.error(`[cron:visit-reminders] could not claim visit ${visit.id}:`, claimError.message)
        result.failed++
        continue
      }
      if (claimed.length === 0) continue

      const businessName = user.business_name?.trim() || user.full_name
      const sent = await sendEmail({
        to: visit.client.email,
        fromName: businessName,
        // The client's reply must reach the groomer, not Routemaster.
        replyTo: user.email,
        ...visitReminderEmail({
          businessName,
          clientName: visit.client.full_name,
          petNames: petsForVisit(visit.client.pets, visit.pet_ids).map((pet) => pet.name),
          visit,
        }),
      })
      if (sent.ok) {
        result.sent++
      } else {
        result.failed++
        stopped = sent.quotaReached
        const { error: undoError } = await supabase
          .from('jobs')
          .update({ reminder_emailed_at: null })
          .eq('id', visit.id)
        if (undoError) console.error(`[cron:visit-reminders] could not reset ${visit.id}:`, undoError.message)
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    }
  }

  if (result.leftOver > 0) console.error('[cron:visit-reminders] email limit reached, not sent:', result.leftOver)
  return NextResponse.json(result)
}
