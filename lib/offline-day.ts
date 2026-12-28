import { formatClock, telHref } from '@/lib/format'
import { petDescription, petsForVisit, petWarnings, type Pet } from '@/lib/pets'

/** Read by public/offline.html, which has its own copy of this name. */
export const OFFLINE_DAY_KEY = 'routemaster-offline-day'

export interface OfflineStop {
  date: string
  time: string
  name: string
  done: boolean
  address: string
  phone: string
  /** Null when the number can't be dialled. */
  call: string | null
  pets: { text: string; warnings: string[]; notes: string }[]
  clientNotes: string
  visitNotes: string
}

export interface OfflineDay {
  userId: string
  savedAt: string
  stops: OfflineStop[]
}

export interface OfflineJob {
  scheduled_date: string
  scheduled_time: string
  status: string
  address: string
  notes: string | null
  pet_ids: string[] | null
  client: { full_name: string; phone: string; notes: string | null; pets: Pet[] } | null
}

/** Only what a groomer needs at the door. No prices, payments or email addresses. */
export function offlineStops(jobs: OfflineJob[]): OfflineStop[] {
  return jobs
    .filter((job) => job.status !== 'cancelled')
    .map((job) => ({
      date: job.scheduled_date,
      time: formatClock(job.scheduled_time),
      name: job.client?.full_name ?? 'Client',
      done: job.status === 'completed',
      address: job.address,
      phone: job.client?.phone ?? '',
      call: telHref(job.client?.phone ?? ''),
      pets: petsForVisit(job.client?.pets, job.pet_ids).map((pet) => ({
        text: [pet.name, petDescription(pet)].filter(Boolean).join(', '),
        warnings: petWarnings(pet, job.scheduled_date),
        notes: pet.care_notes?.trim() ?? '',
      })),
      clientNotes: job.client?.notes?.trim() ?? '',
      visitNotes: job.notes?.trim() ?? '',
    }))
}

export function saveOfflineDay(day: OfflineDay): void {
  try {
    localStorage.setItem(OFFLINE_DAY_KEY, JSON.stringify(day))
  } catch {
    // Storage is full or blocked. An old copy would be wrong, so keep none.
    clearOfflineDay()
  }
}

export function clearOfflineDay(): void {
  try {
    localStorage.removeItem(OFFLINE_DAY_KEY)
  } catch {
    // Storage is blocked, so nothing was saved either.
  }
}

/** Removes the copy unless it belongs to this user. Null: nobody is signed in. */
export function keepOfflineDayOnlyFor(userId: string | null): void {
  try {
    const saved = localStorage.getItem(OFFLINE_DAY_KEY)
    if (saved && (!userId || (JSON.parse(saved) as Partial<OfflineDay>).userId !== userId)) clearOfflineDay()
  } catch {
    clearOfflineDay()
  }
}
