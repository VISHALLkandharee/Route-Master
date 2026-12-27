import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, format } from 'date-fns'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import type { Pet } from '@/lib/pets'
import type { VisitToRemind } from '@/lib/reminders'

export interface TomorrowVisit extends VisitToRemind {
  id: string
  title: string
  pet_ids: string[] | null
  reminder_texted_at: string | null
  reminder_emailed_at: string | null
  client: {
    full_name: string
    phone: string
    preferred_contact: 'sms' | 'call' | 'none'
    pets: Pet[]
  } | null
}

/** Tomorrow's visits that are still on, earliest first. */
export function useTomorrowVisits() {
  const supabase = createClient()
  const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd')

  return useQuery({
    queryKey: ['jobs', 'reminders', tomorrow],
    queryFn: async (): Promise<TomorrowVisit[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select(
          'id, title, scheduled_date, scheduled_time, latest_start_time, pet_ids, reminder_texted_at, reminder_emailed_at, client:clients(full_name, phone, preferred_contact, pets(*))',
        )
        .eq('scheduled_date', tomorrow)
        .eq('status', 'pending')
        .is('deleted_at', null)
        .order('scheduled_time')
      if (error) throw error
      return data as unknown as TomorrowVisit[]
    },
  })
}

/** Records that a client was reminded by text or call, or takes that back. */
export function useMarkReminded() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, reminded }: { id: string; reminded: boolean }) => {
      const { error } = await supabase
        .from('jobs')
        .update({ reminder_texted_at: reminded ? new Date().toISOString() : null })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['jobs', 'reminders'] }),
    onError: () => toast.error("Couldn't save that this client was reminded."),
  })
}
