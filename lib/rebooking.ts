import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { firstName } from '@/lib/sms/link'
import { activePets, joinNames, type Pet } from '@/lib/pets'

export type ServiceType = 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other'

/** Assumed cycle for a client without enough history to measure their own. */
export const DEFAULT_CYCLE_DAYS: Record<ServiceType, number> = {
  pet_grooming: 42,
  pool_cleaning: 7,
  auto_detailing: 30,
  other: 30,
}

const SERVICE_NOUN: Record<ServiceType, string> = {
  pet_grooming: 'groom',
  pool_cleaning: 'pool service',
  auto_detailing: 'detail',
  other: 'visit',
}

/** Clients within this distance of a stop on today's route count as "on the way". */
export const NEAR_ROUTE_KM = 8
/** Show clients this many days before they are due. */
const DUE_SOON_DAYS = 3
/** Past this, the client has probably moved on; stop suggesting them. */
const MAX_OVERDUE_DAYS = 180

export interface ClientForRebooking {
  id: string
  full_name: string
  phone: string
  service_type: ServiceType
  latitude: number | null
  longitude: number | null
  /** Set by the user or an import; see 20261227171903_client_last_visit.sql. */
  last_visit_on?: string | null
  repeat_weeks?: number | null
  pets?: Pick<Pet, 'name' | 'deleted_at' | 'created_at'>[]
}

export interface ClientVisitStats {
  client_id: string
  last_visit: string | null
  next_visit: string | null
  past_visits: number
  typical_gap_days: number | null
}

export interface Point {
  latitude: number
  longitude: number
}

export interface RebookingSuggestion {
  client: ClientForRebooking
  lastVisit: string
  cycleDays: number
  /** Negative when due in the next few days. */
  daysOverdue: number
  /** Kilometres to the nearest stop on today's route, when both are known. */
  distanceKm: number | null
  nearRoute: boolean
}

export function distanceKm(a: Point, b: Point): number {
  const radius = 6371
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLon = toRad(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * radius * Math.asin(Math.sqrt(h))
}

/** What the user set, else the client's own rhythm after two past visits, else the service default. */
export function cycleDaysFor(
  client: Pick<ClientForRebooking, 'service_type' | 'repeat_weeks'>,
  stats: Pick<ClientVisitStats, 'past_visits' | 'typical_gap_days'> | undefined,
): number {
  if (client.repeat_weeks) return client.repeat_weeks * 7
  const measured = stats?.typical_gap_days
  if (stats && stats.past_visits >= 2 && measured && measured > 0) {
    return Math.min(Math.max(measured, 7), 120)
  }
  return DEFAULT_CYCLE_DAYS[client.service_type] ?? DEFAULT_CYCLE_DAYS.other
}

/** The later of the last visit in Routemaster and the date saved on the client. */
export function lastVisitFor(
  client: Pick<ClientForRebooking, 'last_visit_on'>,
  stats: Pick<ClientVisitStats, 'last_visit'> | undefined,
): string | null {
  const dates = [stats?.last_visit, client.last_visit_on].filter((date): date is string => !!date)
  return dates.sort().at(-1) ?? null
}

export type ClientStanding =
  | { kind: 'booked'; date: string }
  | { kind: 'due'; daysOverdue: number }
  | { kind: 'later'; date: string }

/** Where a client stands: booked, due again, or not due yet. Null when unknown. */
export function standingFor(
  client: Pick<ClientForRebooking, 'service_type' | 'repeat_weeks' | 'last_visit_on'>,
  stats: ClientVisitStats | undefined,
  today: string,
): ClientStanding | null {
  if (stats?.next_visit) return { kind: 'booked', date: stats.next_visit }
  const lastVisit = lastVisitFor(client, stats)
  if (!lastVisit) return null
  const cycleDays = cycleDaysFor(client, stats)
  const daysOverdue = differenceInCalendarDays(parseISO(today), parseISO(lastVisit)) - cycleDays
  if (daysOverdue >= -DUE_SOON_DAYS) return { kind: 'due', daysOverdue }
  return { kind: 'later', date: format(addDays(parseISO(lastVisit), cycleDays), 'yyyy-MM-dd') }
}

/** "Due in 2 days", "Due today", "8 days overdue" */
export function dueLabel(daysOverdue: number): string {
  if (daysOverdue === 0) return 'Due today'
  const days = Math.abs(daysOverdue)
  const count = `${days} day${days === 1 ? '' : 's'}`
  return daysOverdue < 0 ? `Due in ${count}` : `${count} overdue`
}

/** Clients we can say nothing about: no visit, nothing booked, no saved date. */
export function clientsWithoutLastVisit<T extends ClientForRebooking>(
  clients: T[],
  stats: ClientVisitStats[],
): T[] {
  const statsByClient = new Map(stats.map((row) => [row.client_id, row]))
  return clients.filter((client) => {
    const row = statsByClient.get(client.id)
    return !row?.next_visit && !lastVisitFor(client, row)
  })
}

/**
 * Clients who are due (or nearly due) for another visit and have nothing
 * booked. Clients near today's route come first, so a gap in the day can be
 * filled with someone already on the way; then the most overdue.
 */
export function findRebookingSuggestions(
  clients: ClientForRebooking[],
  stats: ClientVisitStats[],
  today: string,
  todayStops: Point[],
  limit = 8,
): RebookingSuggestion[] {
  const statsByClient = new Map(stats.map((row) => [row.client_id, row]))
  const todayDate = parseISO(today)
  const suggestions: RebookingSuggestion[] = []

  for (const client of clients) {
    const row = statsByClient.get(client.id)
    const lastVisit = lastVisitFor(client, row)
    if (!row || !lastVisit || row.next_visit) continue

    const cycleDays = cycleDaysFor(client, row)
    const daysSince = differenceInCalendarDays(todayDate, parseISO(lastVisit))
    const daysOverdue = daysSince - cycleDays
    if (daysOverdue < -DUE_SOON_DAYS || daysOverdue > MAX_OVERDUE_DAYS) continue

    let nearest: number | null = null
    if (client.latitude !== null && client.longitude !== null) {
      for (const stop of todayStops) {
        const d = distanceKm(
          { latitude: Number(client.latitude), longitude: Number(client.longitude) },
          stop,
        )
        if (nearest === null || d < nearest) nearest = d
      }
    }

    suggestions.push({
      client,
      lastVisit,
      cycleDays,
      daysOverdue,
      distanceKm: nearest,
      nearRoute: nearest !== null && nearest <= NEAR_ROUTE_KM,
    })
  }

  suggestions.sort((a, b) => {
    if (a.nearRoute !== b.nearRoute) return a.nearRoute ? -1 : 1
    if (a.nearRoute && b.nearRoute) return (a.distanceKm ?? 0) - (b.distanceKm ?? 0)
    return b.daysOverdue - a.daysOverdue
  })

  return suggestions.slice(0, limit)
}

/** A short, personal rebooking text, sent from the user's own phone. */
export function rebookingMessage(suggestion: RebookingSuggestion, businessName: string): string {
  const name = firstName(suggestion.client.full_name)
  const business = businessName.trim() || 'your service provider'
  const pets = activePets(suggestion.client.pets)
  // A pet's visit is a groom, even if the client was imported as "other".
  const noun = pets.length > 0 ? 'groom' : SERVICE_NOUN[suggestion.client.service_type] ?? 'visit'
  // Long lists read badly in a text.
  const petNames = pets.length > 0 && pets.length <= 3 ? joinNames(pets.map((pet) => pet.name)) : ''

  if (suggestion.nearRoute) {
    return `Hi ${name}, it's ${business}. I'll be in your area today and have an opening. Want me to fit in a ${noun}${petNames ? ` for ${petNames}` : ''}? Reply with a time that works.`
  }

  const daysSince = suggestion.cycleDays + suggestion.daysOverdue
  const weeks = Math.max(1, Math.round(daysSince / 7))
  const since = weeks === 1 ? 'about a week' : `about ${weeks} weeks`
  return `Hi ${name}, it's ${business}. It's been ${since} since ${petNames ? `${petNames}'s` : 'your'} last ${noun}. Want to book the next one? Reply with a day that works.`
}
