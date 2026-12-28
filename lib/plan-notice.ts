import { hasProductAccess } from '@/lib/subscription-access'

/** The parts of a user's row that decide what they can open. */
export interface Plan {
  subscription_status: string
  trial_ends_at: string | null
}

const SAVED = 'Everything you added is still saved.'
const PAUSED = 'Reminder emails are paused until then.'

/** Why the app is closed to this person and what opens it. Null when it's open. */
export function closedNotice(plan: Plan, now?: number): { title: string; body: string } | null {
  if (hasProductAccess(plan.subscription_status, plan.trial_ends_at, now)) return null

  switch (plan.subscription_status) {
    case 'unpaid':
      return {
        title: 'Your access is paused',
        body: `Your last payment didn't go through. Update your card and pay the open invoice to open your clients, jobs and routes again. ${SAVED} ${PAUSED}`,
      }
    case 'cancelled':
      return {
        title: 'Your subscription has ended',
        body: `Choose a plan to open your clients, jobs and routes again. ${SAVED} ${PAUSED}`,
      }
    case 'incomplete':
      return {
        title: "Your payment wasn't finished",
        body: `Your plan hasn't started. Choose a plan and finish the payment to open your clients, jobs and routes. ${SAVED} ${PAUSED}`,
      }
    default:
      return {
        title: 'Your free trial has ended',
        body: `Choose a plan to open your clients, jobs and routes again. ${SAVED} ${PAUSED}`,
      }
  }
}

const DAY = 24 * 60 * 60 * 1000

/** The calendar day an instant falls on, as a day number. */
function dayNumber(instant: number, timeZone: string | undefined): number {
  const format = (zone?: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
  let date: string
  try {
    date = format(timeZone)
  } catch {
    date = format('UTC')
  }
  return Date.parse(`${date}T00:00:00Z`) / DAY
}

/** Days until the free trial ends: 0 is today. Null when no trial is running. */
export function trialDaysLeft(plan: Plan, timeZone?: string, now = Date.now()): number | null {
  if (plan.subscription_status !== 'trial' || !plan.trial_ends_at) return null
  if (closedNotice(plan, now)) return null
  return dayNumber(Date.parse(plan.trial_ends_at), timeZone) - dayNumber(now, timeZone)
}

export function trialEndsLabel(daysLeft: number): string {
  if (daysLeft <= 0) return 'Your free trial ends today'
  if (daysLeft === 1) return 'Your free trial ends tomorrow'
  return `Your free trial ends in ${daysLeft} days`
}
