/** Where groomers can write to us. */
export const SUPPORT_EMAIL = 'vk@vishallkumar.com'

/**
 * Paid plans stay closed until a payment provider is live for Routemaster.
 * Set NEXT_PUBLIC_PAYMENTS_OPEN=true in the host's settings to open checkout.
 * Read directly from process.env so Next.js inlines it in the browser too.
 */
export function paymentsOpen(): boolean {
  return process.env.NEXT_PUBLIC_PAYMENTS_OPEN === 'true'
}

/** What to tell someone who wants a paid plan before checkout is open. */
export const PLANS_NOT_OPEN =
  `Paid plans aren't open yet. Email ${SUPPORT_EMAIL} and we'll tell you as soon as they are.`
