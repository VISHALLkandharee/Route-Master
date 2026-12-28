import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO, subDays } from 'date-fns'
import { createClient, getSignedInUserId } from '@/lib/supabase/client'
import { describeRepeat, seriesHorizon } from '@/lib/recurrence'
import { trackGoal } from '@/lib/analytics'
import { visitFieldsForNewClient } from '@/lib/visit-client-change'
import type { PaymentMethod } from '@/lib/payments'
import { PET_COLUMNS, type Pet } from '@/lib/pets'
import { toast } from 'sonner'
import type { TimedVisit } from '@/lib/visit-overlap'

export const jobsQueryKey = (date: string) => ['jobs', date] as const

const JOB_SELECT = `*, client:clients(id, full_name, phone, notes, pets(${PET_COLUMNS})), series:job_series(interval_weeks, active)`

/** Save the repeat rule, then create its visits up to the rolling horizon. */
async function createRepeatingJob(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  input: JobInput,
): Promise<Job> {
  const { data: series, error: seriesError } = await supabase
    .from('job_series')
    .insert({
      user_id: userId,
      client_id: input.client_id,
      title: input.title,
      interval_weeks: input.repeat_weeks,
      start_date: input.scheduled_date,
      scheduled_time: input.scheduled_time,
      latest_start_time: input.latest_start_time || null,
      estimated_duration: input.estimated_duration,
      price: input.price ?? null,
      notes: input.notes || null,
      pet_ids: input.pet_ids ?? null,
    })
    .select('id')
    .single()
  if (seriesError || !series) {
    console.error('Error creating repeating job:', seriesError)
    throw new Error('Could not save the repeating job.')
  }

  const until = seriesHorizon(input.scheduled_date, format(new Date(), 'yyyy-MM-dd'))
  const { error: generateError } = await supabase.rpc('generate_series_jobs', {
    p_series_id: series.id,
    p_until: until,
  })
  if (generateError) {
    console.error('Error creating repeating visits:', generateError)
    // Do not leave a rule behind that has no visits.
    await supabase.from('job_series').update({ active: false }).eq('id', series.id)
    throw new Error('Could not create the repeating visits.')
  }

  const { data: first, error: firstError } = await supabase
    .from('jobs')
    .select(JOB_SELECT)
    .eq('series_id', series.id)
    .eq('scheduled_date', input.scheduled_date)
    .single()
  if (firstError || !first) throw new Error('The repeating job was saved but could not be loaded.')
  return first as unknown as Job
}

export interface Job {
  id: string
  client_id: string
  title: string
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
  scheduled_date: string
  scheduled_time: string
  latest_start_time: string | null
  estimated_duration: number
  order_index: number
  address: string
  latitude: number | null
  longitude: number | null
  notes: string | null
  sms_sent: boolean
  sms_sent_at: string | null
  sms_message: string | null
  price: number | null
  completed_at: string | null
  visit_started_at: string | null
  series_id: string | null
  /** The repeat rule this visit comes from. */
  series: { interval_weeks: number; active: boolean } | null
  /** Which of the client's pets this visit is for. Null: all of them. */
  pet_ids: string[] | null
  paid_at: string | null
  payment_method: PaymentMethod | null
  payment_requested_at: string | null
  created_at: string
  updated_at: string
  client: {
    id: string
    full_name: string
    phone: string
    notes: string | null
    pets: Pet[]
  }
}
export interface JobInput {
  client_id: string
  title: string
  scheduled_date: string
  scheduled_time: string
  latest_start_time?: string | null
  estimated_duration: number
  price?: number
  notes?: string
  /** 0 or undefined: a one-off visit. Otherwise repeat every N weeks. */
  repeat_weeks?: number
  pet_ids?: string[] | null
}

// ─── Read ─────────────────────────────────────────────────────

export function useJobsByDate(date: string | null) {
  const supabase = createClient()

  return useQuery({
    queryKey: jobsQueryKey(date ?? ''),
    enabled: !!date,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Job[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select(JOB_SELECT)
        .eq('scheduled_date', date)
        .is('deleted_at', null)
        .order('order_index', { ascending: true })
        .order('scheduled_time', { ascending: true })

      if (error) {
        console.error('Error fetching jobs by date:', error)
        throw error
      }
      return data as unknown as Job[]
    },
  })
}

export interface BookedVisit extends TimedVisit {
  id: string
  series_id: string | null
  status: Job['status']
  client: { full_name: string } | null
}

export interface WeekVisit {
  id: string
  title: string
  status: Job['status']
  scheduled_date: string
  scheduled_time: string
  client: { full_name: string } | null
}

/** Every visit from one day through another, for the week view. */
export function useWeekVisits(from: string, to: string) {
  const supabase = createClient()

  return useQuery({
    queryKey: ['jobs', 'range', from, to],
    queryFn: async (): Promise<WeekVisit[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, title, status, scheduled_date, scheduled_time, client:clients(full_name)')
        .gte('scheduled_date', from)
        .lte('scheduled_date', to)
        .is('deleted_at', null)
        .order('scheduled_date')
        .order('scheduled_time')
      if (error) throw error
      return data as unknown as WeekVisit[]
    },
  })
}

/** Newest visits shown on a client's page. */
export const CLIENT_VISIT_LIMIT = 100

export type ClientVisit = Pick<
  Job,
  | 'id' | 'title' | 'status' | 'scheduled_date' | 'scheduled_time' | 'price' | 'notes' | 'pet_ids'
  | 'paid_at' | 'completed_at' | 'payment_method' | 'payment_requested_at'
>

export function useClientVisits(clientId: string) {
  const supabase = createClient()

  return useQuery({
    queryKey: ['jobs', 'client', clientId],
    queryFn: async (): Promise<ClientVisit[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select(
          'id, title, status, scheduled_date, scheduled_time, price, notes, pet_ids, paid_at, completed_at, payment_method, payment_requested_at',
        )
        .eq('client_id', clientId)
        .is('deleted_at', null)
        .order('scheduled_date', { ascending: false })
        .order('scheduled_time', { ascending: false })
        .limit(CLIENT_VISIT_LIMIT)
      if (error) throw error
      return data as unknown as ClientVisit[]
    },
  })
}

/** Visits already booked on these days, to warn about a double booking. */
export function useBookedVisits(dates: string[], enabled: boolean) {
  const supabase = createClient()

  return useQuery({
    queryKey: ['jobs', 'booked', ...dates],
    enabled: enabled && dates.length > 0,
    // Ask again each time the form opens: a visit may have just been added.
    staleTime: 0,
    queryFn: async (): Promise<BookedVisit[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, series_id, status, scheduled_date, scheduled_time, latest_start_time, estimated_duration, client:clients(full_name)')
        .in('scheduled_date', dates)
        // A finished visit took its time too, so it counts here.
        .neq('status', 'cancelled')
        .is('deleted_at', null)
      if (error) throw error
      return data as unknown as BookedVisit[]
    },
  })
}

// ─── Create ───────────────────────────────────────────────────

export function useCreateJob() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: JobInput) => {
      const userId = await getSignedInUserId(supabase)
      if (!userId) {
        throw new Error('Your session expired. Please log in again.')
      }

      const { data: client, error: clientError } = await supabase
        .from('clients')
        .select('address, latitude, longitude')
        .eq('id', input.client_id)
        .single()

      if (clientError || !client) throw new Error('Client not found')

      if (input.repeat_weeks && input.repeat_weeks > 0) {
        return createRepeatingJob(supabase, userId, input)
      }

      const { data, error } = await supabase
        .from('jobs')
        .insert({
          user_id: userId,
          client_id: input.client_id,
          title: input.title,
          scheduled_date: input.scheduled_date,
          scheduled_time: input.scheduled_time,
          latest_start_time: input.latest_start_time || null,
          estimated_duration: input.estimated_duration,
          price: input.price ?? null,
          notes: input.notes || null,
          pet_ids: input.pet_ids ?? null,
          address: client.address,
          latitude: client.latitude,
          longitude: client.longitude,
        })
        .select(JOB_SELECT)
        .single()

      if (error) {
        console.error('Error creating job:', error)
        throw error
      }
      return data
    },
    onSuccess: (data: Job, input) => {
      trackGoal(input.repeat_weeks ? 'repeating_job_added' : 'job_added')
      if (input.repeat_weeks) {
        // A series adds visits on many dates.
        queryClient.invalidateQueries({ queryKey: ['jobs'] })
        queryClient.invalidateQueries({ queryKey: ['rebooking'] })
        toast.success(`Repeating job added: ${describeRepeat(input.repeat_weeks).toLowerCase()}`)
        return
      }
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['rebooking'] })
      toast.success('Job added successfully')
    },
    onError: (err: Error) => {
      console.error('Create job error:', err)
      toast.error(err.message || 'Failed to add job')
    },
  })
}

// ─── Update ───────────────────────────────────────────────────

export function useUpdateJob() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...input }: JobInput & { id: string }) => {
      if (!(await getSignedInUserId(supabase))) {
        throw new Error('Your session expired. Please log in again.')
      }

      const { data: saved, error: savedError } = await supabase
        .from('jobs')
        .select('client_id')
        .eq('id', id)
        .single()
      if (savedError || !saved) throw new Error('This job could not be found.')

      // A visit holds its own copy of the address. Giving it to another client
      // must bring that client's address, or directions lead to the first one.
      let newClientFields = {}
      if (saved.client_id !== input.client_id) {
        const { data: client, error: clientError } = await supabase
          .from('clients')
          .select('address, latitude, longitude')
          .eq('id', input.client_id)
          .single()
        if (clientError || !client) throw new Error('Client not found')
        newClientFields = visitFieldsForNewClient(client)
      }

      const { data, error } = await supabase
        .from('jobs')
        .update({
          ...newClientFields,
          client_id: input.client_id,
          title: input.title,
          scheduled_date: input.scheduled_date,
          scheduled_time: input.scheduled_time,
          latest_start_time: input.latest_start_time || null,
          estimated_duration: input.estimated_duration,
          price: input.price ?? null,
          notes: input.notes || null,
          pet_ids: input.pet_ids ?? null,
        })
        .eq('id', id)
        .select(JOB_SELECT)
        .single()

      if (error) {
        console.error('Error updating job:', error)
        // One visit per date is allowed in a repeating series.
        if (error.code === '23505') {
          throw new Error('This repeating visit already has one on that date. Pick another date.')
        }
        throw error
      }
      return data
    },
    onSuccess: () => {
      // A job can move between dates. Invalidate every cached date so the old
      // day no longer shows it and the new day includes it without a reload.
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      toast.success('Job updated successfully')
    },
    onError: (err: Error) => {
      console.error('Update job error:', err)
      toast.error(err.message || 'Failed to update job')
    },
  })
}

// ─── Update this and all later visits of a repeat ─────────────

export function useUpdateSeries() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ job, input }: { job: Job; input: JobInput }) => {
      const seriesId = job.series_id
      if (!seriesId) throw new Error('This visit does not repeat.')
      const userId = await getSignedInUserId(supabase)
      if (!userId) throw new Error('Your session expired. Please log in again.')

      const samePattern =
        input.client_id === job.client_id &&
        input.scheduled_date === job.scheduled_date &&
        input.repeat_weeks === job.series?.interval_weeks

      if (samePattern) {
        const changes = {
          title: input.title,
          scheduled_time: input.scheduled_time,
          latest_start_time: input.latest_start_time || null,
          estimated_duration: input.estimated_duration,
          price: input.price ?? null,
          notes: input.notes || null,
          pet_ids: input.pet_ids ?? null,
        }
        // The rule first: visits added later must follow the change too.
        // Saving again after a failure repeats both steps safely.
        const { error: seriesError } = await supabase.from('job_series').update(changes).eq('id', seriesId)
        if (seriesError) throw seriesError
        const { error } = await supabase
          .from('jobs')
          .update(changes)
          .eq('series_id', seriesId)
          .eq('status', 'pending')
          .is('deleted_at', null)
          .gte('scheduled_date', job.scheduled_date)
        if (error) throw error
        return
      }

      // Another day, rhythm or client: start a new repeat, then end the old
      // one from this visit on. In this order a failure never loses visits.
      const first = await createRepeatingJob(supabase, userId, input)
      const { error: stopError } = await supabase.rpc('stop_job_series', {
        p_series_id: seriesId,
        p_from: job.scheduled_date,
      })
      if (stopError) {
        if (first.series_id) {
          await supabase.rpc('stop_job_series', { p_series_id: first.series_id, p_from: input.scheduled_date })
        }
        throw stopError
      }
    },
    onSuccess: () => toast.success('This and all later visits updated'),
    onError: (err: Error) => {
      console.error('Update series error:', err)
      toast.error('Could not update the repeating visits. Please try again.')
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['routes'] })
    },
  })
}

// ─── Quick Status Update ──────────────────────────────────────

export function useUpdateJobStatus() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      id,
      status,
      date,
    }: { id: string; status: Job['status']; date: string }) => {
      if (!(await getSignedInUserId(supabase))) {
        throw new Error('Your session expired. Please log in again.')
      }

      const { error } = await supabase.rpc('update_job_status_and_route', {
        p_job_id: id,
        p_scheduled_date: date,
        p_status: status,
      })
      if (error) {
        console.error('Error updating job status:', error)
        throw error
      }
    },
    onMutate: async ({ id, status, date }) => {
      const key = jobsQueryKey(date)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<Job[]>(key)

      queryClient.setQueryData<Job[]>(key, (old) =>
        old?.map((j) =>
          j.id === id
            ? {
                ...j,
                status,
                completed_at: status === 'completed' ? new Date().toISOString() : null,
                visit_started_at: status === 'in_progress'
                  ? j.visit_started_at ?? new Date().toISOString()
                  : status === 'pending' || status === 'cancelled'
                    ? null
                    : j.visit_started_at,
              }
            : j
        )
      )

      return { previous, key }
    },
    onError: (err: Error, _vars, context) => {
      console.error('Update job status error:', err)
      if (context?.previous && context?.key) {
        queryClient.setQueryData(context.key, context.previous)
      }
      toast.error(err.message || 'Failed to update job')
    },
    onSuccess: () => {
      toast.success('Job updated')
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['routes', vars.date] })
    },
  })
}

// ─── Past visits nobody marked done ───────────────────────────

/** Older ones say little about when a client is due next. */
export const PAST_VISIT_DAYS = 120
const PAST_VISIT_LIMIT = 100

export interface PastVisit {
  id: string
  title: string
  scheduled_date: string
  client_id: string
  client: { full_name: string } | null
}

export async function fetchPastVisits(supabase: ReturnType<typeof createClient>, today: string) {
  const { data, error } = await supabase
    .from('jobs')
    .select('id, title, scheduled_date, client_id, client:clients(full_name)')
    .eq('status', 'pending')
    .is('deleted_at', null)
    .lt('scheduled_date', today)
    .gte('scheduled_date', format(subDays(parseISO(today), PAST_VISIT_DAYS), 'yyyy-MM-dd'))
    .order('scheduled_date', { ascending: false })
    .limit(PAST_VISIT_LIMIT)
  if (error) throw error
  return data as unknown as PastVisit[]
}

export function usePastVisits() {
  const supabase = createClient()
  const today = format(new Date(), 'yyyy-MM-dd')
  return useQuery({
    queryKey: ['past-visits', today],
    queryFn: () => fetchPastVisits(supabase, today),
  })
}

export function useSettlePastVisits() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ visits, happened }: { visits: PastVisit[]; happened: boolean }) => {
      for (const visit of visits) {
        const { error } = await supabase.rpc('update_job_status_and_route', {
          p_job_id: visit.id,
          p_scheduled_date: visit.scheduled_date,
          p_status: happened ? 'completed' : 'cancelled',
        })
        if (error) throw error
      }
    },
    onSuccess: (_data, { visits, happened }) =>
      toast.success(
        visits.length > 1
          ? `${visits.length} visits marked as done`
          : happened
            ? 'Marked as done'
            : 'Marked as a no-show. It no longer counts as a visit.',
      ),
    onError: (err: Error) => {
      console.error('Settle past visits error:', err)
      toast.error('Could not update every visit. Please try again.')
    },
    onSettled: () => {
      for (const key of ['jobs', 'routes', 'past-visits', 'rebooking', 'unpaid', 'dashboard']) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}

// ─── Record a text sent from the user's own phone ─────────────

export function useMarkTextSent() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, message }: { id: string; date: string; message: string }) => {
      const { error } = await supabase
        .from('jobs')
        .update({ sms_sent: true, sms_sent_at: new Date().toISOString(), sms_message: message })
        .eq('id', id)
      if (error) throw error
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: jobsQueryKey(vars.date) })
    },
    onError: () => toast.error('Could not record the text as sent.'),
  })
}

// ─── Stop Repeating ───────────────────────────────────────────

export function useStopJobSeries() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ seriesId, fromDate }: { seriesId: string; fromDate: string }) => {
      const { data, error } = await supabase.rpc('stop_job_series', {
        p_series_id: seriesId,
        p_from: fromDate,
      })
      if (error) {
        console.error('Error stopping repeating job:', error)
        throw new Error('Could not stop the repeating job.')
      }
      return (data as number | null) ?? 0
    },
    onMutate: () => toast.loading('Stopping the repeating visits...'),
    onSuccess: (removed, _vars, notice) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['rebooking'] })
      toast.success(
        removed === 1
          ? 'Stopped repeating. 1 upcoming visit removed.'
          : `Stopped repeating. ${removed} upcoming visits removed.`,
        { id: notice },
      )
    },
    onError: (err: Error, _vars, notice) => toast.error(err.message, { id: notice }),
  })
}

// ─── Delete (Soft, Optimistic) ────────────────────────────────

export function useDeleteJob() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, date, isOpen }: { id: string; date: string; isOpen: boolean }) => {
      if (!(await getSignedInUserId(supabase))) {
        throw new Error('Your session expired. Please log in again.')
      }

      // Cancelling first lets the database close the day when this was the
      // last open stop. Otherwise the route would stay "in progress".
      if (isOpen) {
        const { error: cancelError } = await supabase.rpc('update_job_status_and_route', {
          p_job_id: id,
          p_scheduled_date: date,
          p_status: 'cancelled',
        })
        if (cancelError) throw cancelError
      }

      const { error } = await supabase
        .from('jobs')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)

      if (error) {
        console.error('Error deleting job:', error)
        throw error
      }
    },
    onMutate: async ({ id, date }) => {
      const key = jobsQueryKey(date)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<Job[]>(key)

      queryClient.setQueryData<Job[]>(key, (old) => old?.filter((j) => j.id !== id))

      return { previous, key }
    },
    onError: (err: Error, _vars, context) => {
      console.error('Delete job error:', err)
      if (context?.previous && context?.key) {
        queryClient.setQueryData(context.key, context.previous)
      }
      toast.error(err.message || 'Failed to delete job')
    },
    onSuccess: () => {
      toast.success('Job deleted')
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['routes', vars.date] })
    },
  })
}
