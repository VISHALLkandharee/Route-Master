import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { createClient, getSignedInUserId } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { trackGoal } from '@/lib/analytics'
import {
  MAX_CLIENT_IMPORT_ROWS,
  normalizeClientEmail,
  normalizeClientPhone,
  type ImportedClient,
} from '@/lib/client-csv'

export const clientsQueryKey = ['clients'] as const

export interface Client {
  id: string
  full_name: string
  email: string | null
  phone: string
  address: string
  latitude: number | null
  longitude: number | null
  preferred_contact: 'sms' | 'call' | 'none'
  service_type: 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other'
  metadata: Record<string, unknown>
  notes: string | null
  created_at: string
  updated_at: string
}

export interface ClientInput {
  full_name: string
  email?: string
  phone: string
  address: string
  preferred_contact: 'sms' | 'call' | 'none'
  service_type: 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other'
  notes?: string
}



async function geocodeClientAddress(address: string): Promise<{ latitude: number | null; longitude: number | null }> {
  try {
    const response = await fetch('/api/geocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address }),
    })
    const data = await response.json()
    return { latitude: data.latitude ?? null, longitude: data.longitude ?? null }
  } catch {
    return { latitude: null, longitude: null }
  }
}

const ADDRESS_NOT_FOUND =
  "Saved, but the map couldn't find this address. Check it for typos. Until then, Navigate uses the address as typed."

/** A client's address and visits are shown on every one of these screens. */
function refreshClientData(queryClient: QueryClient) {
  for (const key of ['clients', 'jobs', 'routes', 'rebooking', 'dashboard']) {
    queryClient.invalidateQueries({ queryKey: [key] })
  }
}

const localToday = () => format(new Date(), 'yyyy-MM-dd')

/**
 * Give a client's upcoming visits their new address. The database trigger
 * does this too, but skips days whose route is already planned, which would
 * send the user to the old address. Returns the planned days that changed.
 */
async function moveUpcomingVisits(
  supabase: ReturnType<typeof createClient>,
  clientId: string,
  location: { address: string; latitude: number | null; longitude: number | null },
): Promise<string[]> {
  const { data, error } = await supabase
    .from('jobs')
    .update(location)
    .eq('client_id', clientId)
    .eq('status', 'pending')
    .is('deleted_at', null)
    .gte('scheduled_date', localToday())
    .select('scheduled_date')
  if (error) throw error

  const dates = [...new Set(((data ?? []) as { scheduled_date: string }[]).map((job) => job.scheduled_date))]
  if (dates.length === 0) return []
  const { data: routes } = await supabase
    .from('routes')
    .select('scheduled_date')
    .in('scheduled_date', dates)
    .in('status', ['optimized', 'in_progress'])
    .is('deleted_at', null)
  return ((routes ?? []) as { scheduled_date: string }[]).map((route) => route.scheduled_date).sort()
}

// ─── Read ─────────────────────────────────────────────────────

export function useClients() {
  const supabase = createClient()

  return useQuery({
    queryKey: clientsQueryKey,
    queryFn: async (): Promise<Client[]> => {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .is('deleted_at', null)
        .order('full_name', { ascending: true })

      if (error) throw error
      return data
    },
  })
}

// ─── Create ───────────────────────────────────────────────────

export function useCreateClient() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: ClientInput) => {
      const userId = await getSignedInUserId(supabase)
      if (!userId) throw new Error('Not authenticated')

      // Save immediately — no geocoding wait
      const { data, error } = await supabase
        .from('clients')
        .insert({ ...input, user_id: userId })
        .select()
        .single()

      if (error) throw error

      // Geocode in background — fire and forget
      geocodeClientAddress(input.address).then(({ latitude, longitude }) => {
        if (latitude && longitude) {
          supabase
            .from('clients')
            .update({ latitude, longitude })
            .eq('id', data.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: clientsQueryKey })
            })
        } else {
          toast.warning(ADDRESS_NOT_FOUND, { duration: 10000 })
        }
      })

      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientsQueryKey })
      trackGoal('client_added')
      toast.success('Client added successfully')
    },
    onError: () => {
      toast.error('Failed to add client')
    },
  })
}

export function useImportClients() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (clients: ImportedClient[]) => {
      if (clients.length === 0) throw new Error('There are no valid clients to import.')
      if (clients.length > MAX_CLIENT_IMPORT_ROWS) {
        throw new Error(`Import up to ${MAX_CLIENT_IMPORT_ROWS} clients at a time.`)
      }

      const userId = await getSignedInUserId(supabase)
      if (!userId) throw new Error('Your session expired. Please log in again.')

      const { data: existing, error: existingError } = await supabase
        .from('clients')
        .select('email, phone')
        .is('deleted_at', null)
      if (existingError) throw new Error('Could not check for duplicate clients. Please try again.')
      const existingClients = (existing ?? []) as Array<{ email: string | null; phone: string }>

      const knownEmails = new Set(
        existingClients.map((client) => normalizeClientEmail(client.email)).filter(Boolean),
      )
      const knownPhones = new Set(
        existingClients.map((client) => normalizeClientPhone(client.phone)).filter(Boolean),
      )
      const uniqueClients: ImportedClient[] = []
      let skipped = 0

      for (const client of clients) {
        const email = normalizeClientEmail(client.email)
        const phone = normalizeClientPhone(client.phone)
        if ((email && knownEmails.has(email)) || (phone && knownPhones.has(phone))) {
          skipped += 1
          continue
        }
        uniqueClients.push(client)
        if (email) knownEmails.add(email)
        if (phone) knownPhones.add(phone)
      }

      if (uniqueClients.length > 0) {
        const { error } = await supabase.from('clients').insert(
          uniqueClients.map((client) => ({ ...client, user_id: userId })),
        )
        if (error) throw new Error('Could not import clients. No clients were added; please retry.')
      }

      return { imported: uniqueClients.length, skipped }
    },
    onSuccess: ({ imported, skipped }) => {
      queryClient.invalidateQueries({ queryKey: clientsQueryKey })
      toast.success(`${imported} client${imported === 1 ? '' : 's'} imported${skipped ? `, ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}.`)
    },
    onError: (error: Error) => toast.error(error.message || 'Could not import clients.'),
  })
}

// ─── Update ───────────────────────────────────────────────────

export function useUpdateClient() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...input }: ClientInput & { id: string }) => {
      const { data: existing } = await supabase
        .from('clients')
        .select('address')
        .eq('id', id)
        .single()

      const addressChanged = existing?.address !== input.address

      // Save immediately. A new address drops the old map position in the same
      // write, so directions can never lead to the previous address.
      const { data, error } = await supabase
        .from('clients')
        .update(addressChanged ? { ...input, latitude: null, longitude: null } : input)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      if (addressChanged) {
        const plannedDays = await moveUpcomingVisits(supabase, id, {
          address: input.address,
          latitude: null,
          longitude: null,
        })
        if (plannedDays.length > 0) {
          const days = plannedDays.map((day) => format(parseISO(day), 'MMM d')).join(', ')
          toast.warning(`The route for ${days} was planned with the old address. Optimize it again.`, {
            duration: 10000,
          })
        }

        // Find the new position in the background.
        geocodeClientAddress(input.address)
          .then(async ({ latitude, longitude }) => {
            if (!latitude || !longitude) {
              toast.warning(ADDRESS_NOT_FOUND, { duration: 10000 })
              return
            }
            // Skip if the address was edited again while this lookup ran.
            const { data: current, error: positionError } = await supabase
              .from('clients')
              .update({ latitude, longitude })
              .eq('id', id)
              .eq('address', input.address)
              .select('id')
              .maybeSingle()
            if (positionError) throw positionError
            if (!current) return
            await moveUpcomingVisits(supabase, id, { address: input.address, latitude, longitude })
          })
          .catch((err) => console.error('Could not save the new map position:', err))
          .finally(() => refreshClientData(queryClient))
      }

      return data
    },
    onSuccess: () => {
      toast.success('Client updated successfully')
    },
    onError: () => toast.error('Failed to update client'),
    onSettled: () => refreshClientData(queryClient),
  })
}

// ─── Delete (Soft, Optimistic) ────────────────────────────────

export function useDeleteClient() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      // The client goes last: if a step fails, they stay in the list and
      // deleting them again finishes the job.
      const { error: seriesError } = await supabase
        .from('job_series')
        .update({ active: false })
        .eq('client_id', id)
        .eq('active', true)
      if (seriesError) throw seriesError

      const { data: removed, error: visitsError } = await supabase
        .from('jobs')
        .update({ deleted_at: new Date().toISOString() })
        .eq('client_id', id)
        .eq('status', 'pending')
        .is('deleted_at', null)
        .gte('scheduled_date', localToday())
        .select('id')
      if (visitsError) throw visitsError

      const { error } = await supabase
        .from('clients')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error

      return removed?.length ?? 0
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: clientsQueryKey })
      const previous = queryClient.getQueryData<Client[]>(clientsQueryKey)

      queryClient.setQueryData<Client[]>(clientsQueryKey, (old) =>
        old?.filter((c) => c.id !== id)
      )

      return { previous }
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(clientsQueryKey, context.previous)
      }
      toast.error('Failed to delete client')
    },
    onSuccess: (removedVisits) => {
      toast.success(
        removedVisits === 0
          ? 'Client deleted'
          : `Client deleted. ${removedVisits} upcoming visit${removedVisits === 1 ? '' : 's'} removed.`,
      )
    },
    onSettled: () => refreshClientData(queryClient),
  })
}
