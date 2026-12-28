import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { trackGoal } from '@/lib/analytics'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/lib/payments'
import { jobsQueryKey } from '@/lib/queries/jobs'
import { useProfile } from '@/lib/queries/profile'

export const unpaidQueryKey = ['unpaid'] as const

/** Most visits listed at once. The card says when there are more. */
export const UNPAID_LIMIT = 100

/** The fields a visit needs to be paid for, shared by Jobs, Routes and the dashboard. */
export interface PayableJob {
  id: string
  scheduled_date: string
  price: number | null
  payment_requested_at: string | null
  client: { full_name: string; phone: string } | null
}

export interface UnpaidJob extends PayableJob {
  title: string
  completed_at: string
}

/**
 * Completed visits with no payment recorded, newest first. A price of 0 is
 * free and left out; a missing price is included, so it isn't forgotten. Visits
 * completed before payment tracking began are left out: nobody recorded
 * whether those were paid.
 */
export function useUnpaidJobs() {
  const supabase = createClient()
  const { data: profile } = useProfile()
  const trackedSince = profile?.payments_tracked_since

  return useQuery({
    queryKey: [...unpaidQueryKey, trackedSince ?? ''],
    enabled: !!trackedSince,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<UnpaidJob[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, title, scheduled_date, price, completed_at, payment_requested_at, client:clients(full_name, phone)')
        .eq('status', 'completed')
        .is('paid_at', null)
        .is('deleted_at', null)
        // No price is not the same as free: someone forgot to write it down.
        .or('price.is.null,price.gt.0')
        .gte('completed_at', trackedSince!)
        .order('scheduled_date', { ascending: false })
        .limit(UNPAID_LIMIT)

      if (error) {
        console.error('Error fetching unpaid visits:', error)
        throw error
      }
      return data as unknown as UnpaidJob[]
    },
  })
}

function refreshAfterPayment(queryClient: ReturnType<typeof useQueryClient>, date: string) {
  queryClient.invalidateQueries({ queryKey: jobsQueryKey(date) })
  queryClient.invalidateQueries({ queryKey: unpaidQueryKey })
}

/** Write down the price of a finished visit that has none. */
export function useSetJobPrice() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, price }: { id: string; date: string; price: number }) => {
      const { error } = await supabase.from('jobs').update({ price }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => toast.success('Price saved'),
    onError: (err: Error) => {
      console.error('Set price error:', err)
      toast.error('Could not save the price.')
    },
    onSettled: (_data, _err, vars) => refreshAfterPayment(queryClient, vars.date),
  })
}

export function useMarkJobPaid() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, method, price }: { id: string; date: string; method: PaymentMethod; price?: number }) => {
      const { data, error } = await supabase
        .from('jobs')
        .update({
          paid_at: new Date().toISOString(),
          payment_method: method,
          ...(price === undefined ? {} : { price }),
        })
        .eq('id', id)
        .select('id')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('This visit could not be found.')
    },
    onSuccess: (_data, vars) => {
      trackGoal('payment_recorded', { method: vars.method })
      toast.success(`Marked as paid (${PAYMENT_METHOD_LABELS[vars.method]})`)
    },
    onError: (err: Error) => {
      console.error('Mark paid error:', err)
      toast.error('Could not record the payment.')
    },
    onSettled: (_data, _err, vars) => refreshAfterPayment(queryClient, vars.date),
  })
}

export function useMarkJobUnpaid() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id }: { id: string; date: string }) => {
      const { error } = await supabase
        .from('jobs')
        .update({ paid_at: null, payment_method: null })
        .eq('id', id)
      if (error) throw error
    },
    onMutate: () => toast.loading('Saving...'),
    onSuccess: (_data, _vars, notice) => toast.success('Marked as unpaid', { id: notice }),
    onError: (err: Error, _vars, notice) => {
      console.error('Mark unpaid error:', err)
      toast.error('Could not update the payment.', { id: notice })
    },
    onSettled: (_data, _err, vars) => refreshAfterPayment(queryClient, vars.date),
  })
}

/** Remember when a payment text was opened, so the user can see who was already asked. */
export function useRecordPaymentRequest() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id }: { id: string; date: string }) => {
      const { error } = await supabase
        .from('jobs')
        .update({ payment_requested_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onError: (err: Error) => {
      console.error('Record payment request error:', err)
      toast.error("Couldn't save that you asked for this payment.")
    },
    onSettled: (_data, _err, vars) => refreshAfterPayment(queryClient, vars.date),
  })
}

/** Takes back a wrong "Asked", for when no message went out after all. */
export function useUndoPaymentRequest() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id }: { id: string; date: string }) => {
      const { error } = await supabase.from('jobs').update({ payment_requested_at: null }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => toast.success('Marked as not asked yet'),
    onError: (err: Error) => {
      console.error('Undo payment request error:', err)
      toast.error('Could not undo it. Please try again.')
    },
    onSettled: (_data, _err, vars) => refreshAfterPayment(queryClient, vars.date),
  })
}
