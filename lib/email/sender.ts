import { Resend } from 'resend'

export type SendEmailInput = {
  to: string
  subject: string
  html: string
  text: string
  /** Shown as the sender. The address stays Routemaster's. */
  fromName?: string
  /** Where replies go. Routemaster support when left out. */
  replyTo?: string
}

export type SendEmailResult =
  | { ok: true; mocked: boolean; messageId?: string }
  | { ok: false; error: string; quotaReached: boolean }

const DEFAULT_FROM = 'Routemaster <hello@contact.vishallkumar.com>'
const REPLY_TO = 'vk@vishallkumar.com'

/** "Happy Tails" <hello@…>: quotes and line breaks could change the header. */
export function senderWithName(from: string, name: string): string {
  const address = /<([^<>]+)>/.exec(from)?.[1] ?? from
  const safeName = name.replace(/["\\<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return safeName ? `"${safeName}" <${address}>` : from
}

let client: Resend | null = null

function getClient(): Resend | null {
  const key = process.env.RESEND_API_KEY
  if (!key) return null
  if (!client) client = new Resend(key)
  return client
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const resend = getClient()

  // No API key (local dev): log instead of sending, so nothing breaks.
  if (!resend) {
    console.log(
      `[email:mock] RESEND_API_KEY not set. Would send to ${input.to}: "${input.subject}"`
    )
    return { ok: true, mocked: true }
  }

  const from = process.env.EMAIL_FROM ?? DEFAULT_FROM
  try {
    const { data, error } = await resend.emails.send({
      from: input.fromName ? senderWithName(from, input.fromName) : from,
      to: input.to,
      replyTo: input.replyTo ?? REPLY_TO,
      subject: input.subject,
      html: input.html,
      text: input.text,
    })

    if (error) {
      console.error('[email] Resend rejected the send:', error.message)
      return { ok: false, error: error.message, quotaReached: /quota/.test(error.name) }
    }

    return { ok: true, mocked: false, messageId: data?.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown email error'
    console.error('[email] send failed:', message)
    return { ok: false, error: message, quotaReached: false }
  }
}