export const MAX_SMS_CHARACTERS = 160
export const OPT_OUT_SUFFIX = ' Reply STOP to opt out.'

export interface MessageContext {
  clientName: string
  businessName: string
  jobTitle: string
  scheduledTime: string
  latestStartTime?: string | null
  estimatedArrivalTime?: string | null
  estimatedArrivalIsLate?: boolean
  /** Off when the groomer texts from their own phone: replies reach a person there. */
  includeOptOut?: boolean
}

/** "Full groom — Sarah Jones" as "Full groom": Sarah knows her own name. */
function serviceName(title: string, clientName: string) {
  const suffix = ` — ${clientName.trim()}`
  const trimmed = title.trim()
  return trimmed.endsWith(suffix) ? trimmed.slice(0, -suffix.length).trim() : trimmed
}

function formatTime(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(value)
  if (!match) return value

  const hour = Number(match[1])
  const minute = match[2]
  const period = hour >= 12 ? 'PM' : 'AM'
  const displayHour = hour % 12 || 12
  return minute === '00' ? `${displayHour} ${period}` : `${displayHour}:${minute} ${period}`
}

function fitToLimit(text: string, suffix: string) {
  if (text.length + suffix.length <= MAX_SMS_CHARACTERS) return `${text}${suffix}`

  const prefixLimit = MAX_SMS_CHARACTERS - suffix.length
  const prefix = text.trimEnd()
  let compactPrefix = ''
  for (const character of Array.from(prefix)) {
    if ((compactPrefix + character + '…').length > prefixLimit) break
    compactPrefix += character
  }
  compactPrefix = `${compactPrefix.trimEnd()}…`
  return `${compactPrefix}${suffix}`
}

/** Build a deterministic SMS without relying on an AI provider or paid API key. */
export async function generateSMSMessage(context: MessageContext): Promise<string> {
  const clientName = context.clientName.trim().split(/\s+/)[0] || 'there'
  const businessName = context.businessName.trim() || 'Your service provider'
  const service = serviceName(context.jobTitle, context.clientName) || 'your service'
  const suffix = context.includeOptOut === false ? '' : OPT_OUT_SUFFIX
  const start = formatTime(context.scheduledTime)
  const estimatedArrival = context.estimatedArrivalTime?.trim()
  if (estimatedArrival) {
    const delay = context.estimatedArrivalIsLate
      ? ` is running late for ${service} and now expects to arrive around ${estimatedArrival}.`
      : ` expects to arrive for ${service} around ${estimatedArrival}.`
    return fitToLimit(`Hi ${clientName}, ${businessName}${delay}`, suffix)
  }

  const arrival = context.latestStartTime
    ? `between ${start} and ${formatTime(context.latestStartTime)}`
    : `at ${start}`

  return fitToLimit(`Hi ${clientName}, ${businessName} expects to arrive for ${service} ${arrival}.`, suffix)
}
