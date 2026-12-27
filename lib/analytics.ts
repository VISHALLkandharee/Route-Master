/**
 * Product goals for the activation funnel, recorded as DataFast custom goals
 * (the analytics script loaded in app/layout.tsx). Calls before the script
 * loads are queued by the stub in the layout; without analytics this is a no-op.
 *
 * Funnel: signup → client_added → job_added → route_optimized →
 * arrival_texts_sent, plus rebooking/review/payment actions that show retention.
 */
export type GoalName =
  | 'signup'
  | 'onboarding_completed'
  | 'client_added'
  | 'job_added'
  | 'repeating_job_added'
  | 'route_optimized'
  | 'arrival_texts_sent'
  | 'rebooking_text_opened'
  | 'visit_reminder_opened'
  | 'review_request_opened'
  | 'payment_request_opened'
  | 'payment_recorded'
  | 'checkout_started'

type DataFast = (goal: string, params?: Record<string, string>) => void

export function trackGoal(goal: GoalName, params?: Record<string, string>) {
  if (typeof window === 'undefined') return
  try {
    const datafast = (window as unknown as { datafast?: DataFast }).datafast
    datafast?.(goal, params)
  } catch {
    // Analytics must never break the product.
  }
}
