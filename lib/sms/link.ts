/**
 * Build an sms: link that opens the user's own messaging app with the text
 * filled in. The message is sent from their own number, which their clients
 * already recognise, and needs no SMS provider or carrier registration.
 *
 * "sms:<number>?&body=" is the form that both iOS and Android accept.
 */
export function smsHref(phone: string, body: string): string | null {
  const number = parsePhoneDigits(phone)
  if (!number) return null
  return body ? `sms:${number}?&body=${encodeURIComponent(body)}` : `sms:${number}`
}

/** Digits a phone can dial, keeping an international "+". Null when it isn't a number. */
export function parsePhoneDigits(phone: string): string | null {
  const trimmed = phone.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return null
  return trimmed.startsWith('+') ? `+${digits}` : digits
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || 'there'
}

/** Thank-you text with the business's review link, sent after a completed visit. */
export function reviewRequestMessage(clientName: string, businessName: string, reviewUrl: string): string {
  const business = businessName.trim() || 'us'
  return `Hi ${firstName(clientName)}, thanks for choosing ${business} today! If you were happy with the visit, a quick review would mean a lot: ${reviewUrl.trim()}`
}
