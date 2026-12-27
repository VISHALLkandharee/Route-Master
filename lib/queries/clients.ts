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
import { PET_COLUMNS, type Pet, type PetInput } from '@/lib/pets'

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
  last_visit_on: string | null
  repeat_weeks: number | null
  pets: Pet[]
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
  last_visit_on?: string | null
  repeat_weeks?: number | null
  /** The client's full list of pets. Left out: pets are not touched. */
  pets?: PetInput[]
  /** Pets the user took off this client in the form. */
  removed_pet_ids?: string[]
}

const PETS_NOT_SAVED =
  "The client was saved, but the pets weren't. Open the client and save the pets again."

/**
 * Save a client's pets in one request, so either all changes land or none.
 * Removed pets are soft-deleted. Only the ones the user removed: a pet added
 * on another device since the form opened must stay.
 */
async function savePets(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  clientId: string,
  pets: PetInput[],
  removedIds: string[] = [],
) {
  const { data: saved, error: savedError } = await supabase
    .from('pets')
    .select(PET_COLUMNS)
    .eq('client_id', clientId)
    .is('deleted_at', null)
  if (savedError) throw savedError

  const now = Date.now()
  const before = (saved ?? []) as unknown as Pet[]
  const createdAt = new Map(before.map((pet) => [pet.id, pet.created_at]))
  const rows = [
    ...pets.map((pet, index) => ({
      ...pet,
      id: pet.id ?? crypto.randomUUID(),
      deleted_at: null as string | null,
      // Keeps the order they were typed in.
      created_at: (pet.id && createdAt.get(pet.id)) || new Date(now + index).toISOString(),
    })),
    ...before
      .filter((pet) => removedIds.includes(pet.id))
      .map((pet) => ({ ...pet, deleted_at: new Date(now).toISOString() })),
  ].map((pet) => ({ ...pet, user_id: userId, client_id: clientId }))
  if (rows.length === 0) return

  const { error } = await supabase.from('pets').upsert(rows)
  if (error) throw error
}

interface GeocodeResult {
  latitude: number | null
  longitude: number | null
  /** The map only found the town or ZIP code, not the street. */
  approximate: boolean
  /** The lookup itself failed, so nothing is known about the address. */
  failed: boolean
}

async function geocodeClientAddress(address: string): Promise<GeocodeResult> {
  try {
    const response = await fetch('/api/geocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address }),
    })
    const data = await response.json()
    return {
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      approximate: data.approximate === true,
      failed: !response.ok,
    }
  } catch {
    return { latitude: null, longitude: null, approximate: false, failed: true }
  }
}

const ADDRESS_NOT_FOUND =
  "Saved, but the map couldn't find this address. Check it for typos. Until then, Navigate uses the address as typed."

const ADDRESS_ONLY_AREA =
  "Saved, but the map only found the town, not the street. Check the address for typos, or Navigate may lead to the middle of town."

const ADDRESS_NOT_CHECKED =
  "Saved. The map isn't answering right now, so this address isn't checked yet. Planning a route will look it up again."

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
        .select(`*, pets(${PET_COLUMNS})`)
        .is('deleted_at', null)
        .is('pets.deleted_at', null)
        .order('full_name', { ascending: true })

      if (error) throw error
      return data as unknown as Client[]
    },
  })
}

// ─── Create ───────────────────────────────────────────────────

export function useCreateClient() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (values: ClientInput) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { pets, removed_pet_ids, ...input } = values
      const userId = await getSignedInUserId(supabase)
      if (!userId) throw new Error('Not authenticated')

      // Save immediately — no geocoding wait
      const { data, error } = await supabase
        .from('clients')
        .insert({ ...input, user_id: userId })
        .select()
        .single()

      if (error) throw error

      if (pets?.length) {
        try {
          await savePets(supabase, userId, data.id, pets)
        } catch (petsError) {
          // Failing here would invite a second try and a duplicate client.
          console.error('Could not save pets:', petsError)
          toast.error(PETS_NOT_SAVED, { duration: 10000 })
        }
      }

      // Geocode in background — fire and forget
      geocodeClientAddress(input.address).then(({ latitude, longitude, approximate, failed }) => {
        if (latitude && longitude) {
          if (approximate) toast.warning(ADDRESS_ONLY_AREA, { duration: 10000 })
          supabase
            .from('clients')
            .update({ latitude, longitude })
            .eq('id', data.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: clientsQueryKey })
            })
        } else {
          toast.warning(failed ? ADDRESS_NOT_CHECKED : ADDRESS_NOT_FOUND, { duration: 10000 })
        }
      })

      return data
    },
    onSuccess: () => {
      refreshClientData(queryClient)
      trackGoal('client_added')
      toast.success('Client added successfully')
    },
    onError: () => {
      toast.error('Failed to add client')
    },
  })
}

export interface ImportedClientRef {
  id: string
  full_name: string
  last_visit_on: string | null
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
          // Many lists have one row per pet. Keep the extra pets with the
          // client from the earlier row instead of losing them.
          const earlier = uniqueClients.find(
            (row) =>
              (email && normalizeClientEmail(row.email) === email) ||
              (phone && normalizeClientPhone(row.phone) === phone),
          )
          const extraPets = client.pets.filter(
            (pet) => !earlier?.pets.some((known) => known.name.toLowerCase() === pet.name.toLowerCase()),
          )
          if (earlier && extraPets.length > 0) {
            earlier.pets.push(...extraPets)
          } else {
            skipped += 1
          }
          continue
        }
        uniqueClients.push({ ...client, pets: [...client.pets] })
        if (email) knownEmails.add(email)
        if (phone) knownPhones.add(phone)
      }

      let importedClients: ImportedClientRef[] = []
      if (uniqueClients.length > 0) {
        const rows = uniqueClients.map((client) => ({ ...client, id: crypto.randomUUID(), user_id: userId }))
        const { error } = await supabase.from('clients').insert(
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          rows.map(({ pets, ...client }) => client),
        )
        if (error) throw new Error('Could not import clients. No clients were added; please retry.')

        importedClients = rows.map(({ id, full_name, last_visit_on }) => ({ id, full_name, last_visit_on }))

        const now = Date.now()
        const pets = rows.flatMap((client) =>
          client.pets.map((pet, index) => ({
            ...pet,
            user_id: userId,
            client_id: client.id,
            created_at: new Date(now + index).toISOString(),
          })),
        )
        if (pets.length > 0) {
          const { error: petsError } = await supabase.from('pets').insert(pets)
          if (petsError) {
            console.error('Could not import pets:', petsError)
            toast.error("The clients were imported, but their pets weren't. Add the pets in each client.", {
              duration: 10000,
            })
          }
        }
      }

      return {
        imported: uniqueClients.length,
        skipped,
        clients: importedClients,
      }
    },
    onSuccess: ({ imported, skipped }) => {
      refreshClientData(queryClient)
      toast.success(`${imported} client${imported === 1 ? '' : 's'} imported${skipped ? `, ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}.`)
    },
    onError: (error: Error) => toast.error(error.message || 'Could not import clients.'),
  })
}

// ─── Last visits, several clients at once ─────────────────────

export function useSaveLastVisits() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (dates: { id: string; last_visit_on: string }[]) => {
      const idsByDate = new Map<string, string[]>()
      for (const { id, last_visit_on } of dates) {
        idsByDate.set(last_visit_on, [...(idsByDate.get(last_visit_on) ?? []), id])
      }
      for (const [last_visit_on, ids] of idsByDate) {
        const { error } = await supabase.from('clients').update({ last_visit_on }).in('id', ids)
        if (error) throw error
      }
      return dates.length
    },
    onSuccess: (count) => toast.success(`Last visit saved for ${count} client${count === 1 ? '' : 's'}.`),
    onError: (error) => {
      console.error('Could not save last visits:', error)
      toast.error('Some last visits could not be saved. Please try again.')
    },
    onSettled: () => refreshClientData(queryClient),
  })
}

// ─── Update ───────────────────────────────────────────────────

export function useUpdateClient() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, pets, removed_pet_ids, ...input }: ClientInput & { id: string }) => {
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

      if (pets) {
        try {
          const userId = await getSignedInUserId(supabase)
          if (!userId) throw new Error('Not authenticated')
          await savePets(supabase, userId, id, pets, removed_pet_ids)
        } catch (petsError) {
          console.error('Could not save pets:', petsError)
          toast.error(PETS_NOT_SAVED, { duration: 10000 })
        }
      }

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
          .then(async ({ latitude, longitude, approximate, failed }) => {
            if (!latitude || !longitude) {
              toast.warning(failed ? ADDRESS_NOT_CHECKED : ADDRESS_NOT_FOUND, { duration: 10000 })
              return
            }
            if (approximate) toast.warning(ADDRESS_ONLY_AREA, { duration: 10000 })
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
