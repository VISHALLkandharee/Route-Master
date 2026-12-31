import { hasProductAccess } from '@/lib/subscription-access'
import { PLANS_NOT_OPEN, paymentsOpen } from '@/lib/payments-open'

/** The parts of a user's row that decide what they can do. */
export interface Plan {
  subscription_status: string
  trial_ends_at: string | null
}

const LOOK = 'You can still look at everything you added, but not add or change anything.'
const PAUSED = 'Reminder emails are paused until then.'

/** The way back in: a plan once checkout is open, otherwise a word with us. */
function chooseLine(): string {
  return paymentsOpen() ? 'Choose a plan to carry on.' : PLANS_NOT_OPEN
}

/** Why this person can only look, and what changes that. Null while their plan is open. */
export function closedNotice(plan: Plan, now?: number): { title: string; body: string } | null {
  if (hasProductAccess(plan.subscription_status, plan.trial_ends_at, now)) return null

  switch (plan.subscription_status) {
    case 'unpaid':
      return {
        title: 'Your access is paused',
        body: `Your last payment didn't go through. ${LOOK} Update your card and pay the open invoice to carry on. ${PAUSED}`,
      }
    case 'cancelled':
      return {
        title: 'Your subscription has ended',
        body: `${LOOK} ${chooseLine()} ${PAUSED}`,
      }
    case 'incomplete':
      return {
        title: "Your payment wasn't finished",
        body: `Your plan hasn't started. ${LOOK} ${paymentsOpen() ? 'Choose a plan and finish the payment to carry on.' : PLANS_NOT_OPEN} ${PAUSED}`,
      }
    default:
      return {
        title: 'Your free trial has ended',
        body: `${LOOK} ${chooseLine()} ${PAUSED}`,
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
