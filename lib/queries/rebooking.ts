import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { createClient } from '@/lib/supabase/client'
import { fetchPastVisits } from '@/lib/queries/jobs'
import {
  clientsWithoutLastVisit,
  findRebookingSuggestions,
  type ClientForRebooking,
  type ClientVisitStats,
  type Point,
  type RebookingSuggestion,
} from '@/lib/rebooking'

export const rebookingQueryKey = ['rebooking'] as const

export interface RebookingData {
  suggestions: RebookingSuggestion[]
  /** Clients left out because we don't know when they were last seen. */
  withoutLastVisit: { id: string; full_name: string }[]
  businessName: string
  hasRouteToday: boolean
}

export function useRebookingSuggestions() {
  const supabase = createClient()
  const today = format(new Date(), 'yyyy-MM-dd')

  return useQuery({
    queryKey: [...rebookingQueryKey, today],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<RebookingData> => {
      const [statsResult, clientsResult, todayJobsResult, profileResult, pastVisits] = await Promise.all([
        supabase.rpc('client_visit_stats', { p_today: today }),
        supabase
          .from('clients')
          .select('id, full_name, phone, service_type, latitude, longitude, last_visit_on, repeat_weeks, pets(name, deleted_at, created_at)')
          .is('deleted_at', null),
        supabase
          .from('jobs')
          .select('latitude, longitude')
          .eq('scheduled_date', today)
          .is('deleted_at', null)
          .neq('status', 'cancelled'),
        supabase.from('users').select('full_name, business_name').single(),
        fetchPastVisits(supabase, today),
      ])

      if (statsResult.error) throw statsResult.error
      if (clientsResult.error) throw clientsResult.error
      if (todayJobsResult.error) throw todayJobsResult.error

      type StopRow = { latitude: number | null; longitude: number | null }
      const todayStops: Point[] = ((todayJobsResult.data ?? []) as StopRow[])
        .filter((job) => job.latitude !== null && job.longitude !== null)
        .map((job) => ({ latitude: Number(job.latitude), longitude: Number(job.longitude) }))

      // Until the user says whether a recent visit happened, we don't know when
      // this client is due. Texting "it's been 8 weeks" could be wrong.
      const undecided = new Set(pastVisits.map((visit) => visit.client_id))
      const clients = ((clientsResult.data ?? []) as unknown as ClientForRebooking[]).filter(
        (client) => !undecided.has(client.id),
      )
      const stats = (statsResult.data ?? []) as ClientVisitStats[]

      return {
        withoutLastVisit: clientsWithoutLastVisit(clients, stats)
          .map(({ id, full_name }) => ({ id, full_name }))
          .sort((a, b) => a.full_name.localeCompare(b.full_name)),
        suggestions: findRebookingSuggestions(
          clients,
          stats,
          today,
          todayStops,
        ),
        businessName: profileResult.data?.business_name || profileResult.data?.full_name || '',
        hasRouteToday: todayStops.length > 0,
      }
    },
  })
}

/** Each client's last and next visit, by client id. */
export function useClientVisitStats() {
  const supabase = createClient()
  const today = format(new Date(), 'yyyy-MM-dd')

  return useQuery({
    queryKey: [...rebookingQueryKey, 'stats', today],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('client_visit_stats', { p_today: today })
      if (error) throw error
      return new Map(((data ?? []) as ClientVisitStats[]).map((row) => [row.client_id, row]))
    },
  })
}
