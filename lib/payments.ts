import { format, parseISO } from 'date-fns'
import { firstName } from '@/lib/sms/link'

/**
 * Getting paid for a visit: the user texts the client the total with links to
 * their own Venmo, Cash App, PayPal or other payment page, then records how
 * the client paid. The money goes straight to the user.
 *
 * Link formats:
 * - Venmo:    venmo.com/<user>?txn=pay&amount=<n>&note=<text>  (venmo.com/paymentlinks)
 * - Cash App: cash.app/$<cashtag>/<n>                          (amount suffix on a $Cashtag link)
 * - PayPal:   paypal.me/<name>/<n>                             (PayPal.Me help: "PayPal.Me/name/25")
 */

export const PAYMENT_METHODS = [
  'cash',
  'card',
  'venmo',
  'cashapp',
  'paypal',
  'zelle',
  'check',
  'other',
] as const

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  venmo: 'Venmo',
  cashapp: 'Cash App',
  paypal: 'PayPal',
  zelle: 'Zelle',
  check: 'Check',
  other: 'Other',
}

/** Where clients can pay this business, as saved in Settings. */
export interface PaymentHandles {
  venmo_username: string | null
  cashapp_cashtag: string | null
  paypal_username: string | null
  payment_url: string | null
}

// Same rules as the database CHECK constraints. They also keep a saved name
// from adding its own path or query string to the link it is placed in.
const VENMO_RE = /^[A-Za-z0-9_-]{1,30}$/
const CASHTAG_RE = /^[A-Za-z0-9_-]{1,30}$/
const PAYPAL_RE = /^[A-Za-z0-9]{1,30}$/
const URL_RE = /^https:\/\/\S+$/i

export const isValidVenmoUsername = (value: string) => VENMO_RE.test(value)
export const isValidCashtag = (value: string) => CASHTAG_RE.test(value)
export const isValidPaypalUsername = (value: string) => PAYPAL_RE.test(value)
export const isValidPaymentUrl = (value: string) => URL_RE.test(value) && value.length <= 500

/** First path segment after a known host prefix, without query or fragment. */
function stripLink(input: string, hostPrefix: RegExp): string {
  const withoutHost = input.trim().replace(hostPrefix, '')
  return withoutHost.replace(/[?#].*$/, '').split('/').filter(Boolean)[0] ?? ''
}

/** Accepts "name", "@name", "venmo.com/name" or "https://venmo.com/u/name". */
export function normalizeVenmoUsername(input: string): string {
  return stripLink(input, /^(https?:\/\/)?(www\.|account\.)?venmo\.com\/(u\/)?/i).replace(/^@/, '')
}

/** Accepts "name", "$name" or "https://cash.app/$name". */
export function normalizeCashtag(input: string): string {
  return stripLink(input, /^(https?:\/\/)?(www\.)?cash\.app\//i).replace(/^\$/, '')
}

/** Accepts "name", "paypal.me/name" or "https://www.paypal.com/paypalme/name". */
export function normalizePaypalUsername(input: string): string {
  return stripLink(input, /^(https?:\/\/)?(www\.)?(paypal\.me\/|paypal\.com\/paypalme\/)/i)
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** "$85.00", "$1,250.50". */
export function formatMoney(amount: number): string {
  return usd.format(amount)
}

/** "85", "$85.50" or "1,250" as a number. Null when it isn't a price. */
export function parsePrice(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,(?=\d{3}(\D|$))/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const amount = Number(cleaned)
  return amount <= 100000 ? amount : null
}

/** Amount as it goes into a payment link: "85" or "85.50", never "$". */
function linkAmount(amount: number): string {
  const cents = Math.round(amount * 100)
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

export interface PaymentLink {
  method: 'venmo' | 'cashapp' | 'paypal' | 'other'
  label: string
  url: string
}

/** Links for each saved payment option, with the amount filled in where the service allows it. */
export function paymentLinks(handles: PaymentHandles, amount: number, note: string): PaymentLink[] {
  const links: PaymentLink[] = []
  const amt = linkAmount(amount)
  const venmo = handles.venmo_username?.trim()
  const cashtag = handles.cashapp_cashtag?.trim()
  const paypal = handles.paypal_username?.trim()
  const url = handles.payment_url?.trim()

  if (venmo && isValidVenmoUsername(venmo)) {
    links.push({
      method: 'venmo',
      label: 'Venmo',
      url: `https://venmo.com/${venmo}?txn=pay&amount=${amt}&note=${encodeURIComponent(note)}`,
    })
  }
  if (cashtag && isValidCashtag(cashtag)) {
    links.push({ method: 'cashapp', label: 'Cash App', url: `https://cash.app/$${cashtag}/${amt}` })
  }
  if (paypal && isValidPaypalUsername(paypal)) {
    links.push({ method: 'paypal', label: 'PayPal', url: `https://paypal.me/${paypal}/${amt}` })
  }
  if (url && isValidPaymentUrl(url)) {
    links.push({ method: 'other', label: 'Pay online', url })
  }
  return links
}

export function hasPaymentOption(handles: PaymentHandles): boolean {
  return paymentLinks(handles, 1, '').length > 0
}

export interface PaymentRequestInput {
  clientName: string
  businessName: string
  amount: number
  /** yyyy-MM-dd of the visit. */
  visitDate: string
  /** yyyy-MM-dd today, in the user's time zone. */
  today: string
  /** True when the client was already asked to pay for this visit. */
  askedBefore: boolean
  links: PaymentLink[]
}

/** Payment note shown in Venmo, e.g. "Paws on Wheels visit 12/8". */
export function paymentNote(businessName: string, visitDate: string): string {
  const day = format(parseISO(visitDate), 'M/d')
  const business = businessName.trim()
  return business ? `${business} visit ${day}` : `Visit ${day}`
}

/**
 * Text sent to the client. The first one thanks them and gives the total. Later
 * ones follow up, and allow for a payment the groomer hasn't marked yet.
 */
export function paymentRequestMessage(input: PaymentRequestInput): string {
  const name = firstName(input.clientName)
  const business = input.businessName.trim()
  const total = formatMoney(input.amount)

  const day = input.visitDate === input.today ? 'today' : `on ${format(parseISO(input.visitDate), 'MMM d')}`

  let opener: string
  if (input.askedBefore) {
    opener = `Hi ${name}, a friendly reminder${business ? ` from ${business}` : ''}: ${total} for your visit ${day} is still open.`
  } else if (day === 'today') {
    opener = `Hi ${name}, thanks for choosing ${business || 'us'} today! Your total is ${total}.`
  } else {
    opener = `Hi ${name}, thanks for choosing ${business || 'us'}! The total for your visit ${day} is ${total}.`
  }

  const parts = [opener]
  if (input.links.length === 1) {
    parts.push(`You can pay here: ${input.links[0].url}`)
  } else if (input.links.length > 1) {
    parts.push(`You can pay with:\n${input.links.map((l) => `${l.label}: ${l.url}`).join('\n')}`)
  }
  parts.push(input.askedBefore ? 'If you already paid, please ignore this. Thank you!' : 'Thank you!')
  return parts.join('\n\n')
}

export type PaymentState = 'paid' | 'unpaid' | 'no_price' | 'untracked' | 'none'

export interface PaymentFields {
  status: string
  price: number | null
  paid_at: string | null
  completed_at: string | null
}

/**
 * - paid: payment recorded
 * - unpaid: completed, priced, and completed after payment tracking began
 * - untracked: completed before payment tracking began (unknown, not counted as owed)
 * - no_price: like unpaid, but nobody wrote down a price
 * - none: not completed yet, or free (a price of 0)
 */
export function paymentState(job: PaymentFields, trackedSince: string | null | undefined): PaymentState {
  if (job.paid_at) return 'paid'
  if (job.status !== 'completed' || (job.price !== null && job.price <= 0)) return 'none'
  // Unknown start (profile still loading, or the database not migrated yet):
  // claim nothing rather than label every past visit unpaid.
  if (!trackedSince) return 'untracked'
  if (!job.completed_at || Date.parse(job.completed_at) < Date.parse(trackedSince)) return 'untracked'
  return job.price === null ? 'no_price' : 'unpaid'
}
