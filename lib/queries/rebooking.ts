import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { createClient } from '@/lib/supabase/client'
import {
  findRebookingSuggestions,
  type ClientForRebooking,
  type ClientVisitStats,
  type Point,
  type RebookingSuggestion,
} from '@/lib/rebooking'

export const rebookingQueryKey = ['rebooking'] as const

export interface RebookingData {
  suggestions: RebookingSuggestion[]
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
      const [statsResult, clientsResult, todayJobsResult, profileResult] = await Promise.all([
        supabase.rpc('client_visit_stats', { p_today: today }),
        supabase
          .from('clients')
          .select('id, full_name, phone, service_type, latitude, longitude, pets(name, deleted_at, created_at)')
          .is('deleted_at', null),
        supabase
          .from('jobs')
          .select('latitude, longitude')
          .eq('scheduled_date', today)
          .is('deleted_at', null)
          .neq('status', 'cancelled'),
        supabase.from('users').select('full_name, business_name').single(),
      ])

      if (statsResult.error) throw statsResult.error
      if (clientsResult.error) throw clientsResult.error
      if (todayJobsResult.error) throw todayJobsResult.error

      type StopRow = { latitude: number | null; longitude: number | null }
      const todayStops: Point[] = ((todayJobsResult.data ?? []) as StopRow[])
        .filter((job) => job.latitude !== null && job.longitude !== null)
        .map((job) => ({ latitude: Number(job.latitude), longitude: Number(job.longitude) }))

      return {
        suggestions: findRebookingSuggestions(
          (clientsResult.data ?? []) as ClientForRebooking[],
          (statsResult.data ?? []) as ClientVisitStats[],
          today,
          todayStops,
        ),
        businessName: profileResult.data?.business_name || profileResult.data?.full_name || '',
        hasRouteToday: todayStops.length > 0,
      }
    },
  })
}
