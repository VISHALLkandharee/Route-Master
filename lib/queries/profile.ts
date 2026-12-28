import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient, getSignedInUserId } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { trackGoal } from '@/lib/analytics'

// ─── Types ────────────────────────────────────────────────────

export const profileQueryKey = ['profile'] as const

export interface UserProfile {
  id: string
  full_name: string
  email: string
  phone: string | null
  business_name: string | null
  business_type: 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other' | null
  avatar_url: string | null
  timezone: string
  workday_start: string
  workday_end: string
  review_url: string | null
  venmo_username: string | null
  cashapp_cashtag: string | null
  paypal_username: string | null
  payment_url: string | null
  payments_tracked_since: string
  subscription_status: 'trial' | 'trialing' | 'active' | 'past_due' | 'cancelled' | 'unpaid' | 'incomplete'
  trial_ends_at: string
  onboarding_completed: boolean
  notification_preferences: {
    email_summary: boolean
    sms_alerts: boolean
    job_reminders: boolean
    /** Missing until the groomer first turns it on. */
    client_reminder_emails?: boolean
  }
  created_at: string
  updated_at: string
}
interface OnboardingData {
  business_type: 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other'
  business_name: string
  phone: string
  timezone: string
}

// ─── Read Profile ─────────────────────────────────────────────

export function useProfile() {
  const supabase = createClient()

  return useQuery({
    queryKey: profileQueryKey,
    queryFn: async (): Promise<UserProfile> => {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .single()

      if (error) throw error
      return data
    },
  })
}

const CONFIRM_EVERY_MS = 2000
const CONFIRM_TRIES = 20

/**
 * Stripe tells us about a payment a moment after sending the person back, so
 * the plan is read again until it shows. Then the page is refreshed too, which
 * opens the menu. Returns true once the wait takes too long.
 */
export function useRefreshPlanWhile(isWaiting: boolean): boolean {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [isLate, setIsLate] = useState(false)
  const hasWaited = useRef(false)

  useEffect(() => {
    if (!isWaiting) {
      if (hasWaited.current) router.refresh()
      hasWaited.current = false
      return
    }
    hasWaited.current = true
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      void queryClient.invalidateQueries({ queryKey: profileQueryKey })
      if (tries === CONFIRM_TRIES) {
        setIsLate(true)
        clearInterval(timer)
      }
    }, CONFIRM_EVERY_MS)
    return () => clearInterval(timer)
  }, [isWaiting, queryClient, router])

  return isLate
}

// ─── Complete Onboarding (Optimistic) ────────────────────────

export function useCompleteOnboarding() {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const router = useRouter()

  return useMutation({
    mutationFn: async (data: OnboardingData) => {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) throw new Error('Not authenticated')

      const user = userData.user
      const email = user.email?.trim().toLowerCase()
      if (!email) {
        throw new Error('Your account does not have an email address. Please contact support.')
      }

      // The auth.users trigger normally creates this profile. Recover if that
      // trigger was missing or failed during signup, including for existing
      // accounts, before attempting the onboarding update.
      const metadataName =
        user.user_metadata?.full_name ?? user.user_metadata?.name
      const fullName =
        (typeof metadataName === 'string' && metadataName.trim()) ||
        email.split('@')[0] ||
        'User'
      const metadataAvatar =
        user.user_metadata?.avatar_url ?? user.user_metadata?.picture

      const { error: profileError } = await supabase.from('users').upsert(
        {
          id: user.id,
          email,
          full_name: fullName,
          ...(typeof metadataAvatar === 'string' && metadataAvatar
            ? { avatar_url: metadataAvatar }
            : {}),
        },
        { onConflict: 'id', ignoreDuplicates: true },
      )

      if (profileError) {
        throw new Error(`Could not prepare your account profile: ${profileError.message}`)
      }

      const { data: updatedProfile, error } = await supabase
        .from('users')
        .update({
          business_type: data.business_type,
          business_name: data.business_name,
          phone: data.phone,
          timezone: data.timezone,
          onboarding_completed: true,
        })
        .eq('id', userData.user.id)
        .select('id')
        .maybeSingle()

      if (error) throw error
      // maybeSingle returns null when RLS hides the row or the insert could not
      // create it. Treat that as a failed save rather than a false success.
      if (!updatedProfile) {
        throw new Error('Your account profile could not be found. Please retry or contact support.')
      }
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileQueryKey })
      trackGoal('onboarding_completed')
      router.replace('/dashboard')
    },
    onError: (error) => {
      console.error('Onboarding save failed:', error)
      toast.error('Something went wrong. Please try again.')
    },
  })
}

// ─── Update Profile ───────────────────────────────────────────

interface UpdateProfileInput {
  full_name: string
  phone: string
  business_name: string
  business_type: 'pet_grooming' | 'pool_cleaning' | 'auto_detailing' | 'other'
  timezone: string
  workday_start: string
  workday_end: string
  review_url: string | null
}

export function useUpdateProfile() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: UpdateProfileInput) => {
      const userId = await getSignedInUserId(supabase)
      if (!userId) {
        throw new Error('Your session expired. Please log in again.')
      }

      const { error } = await supabase
        .from('users')
        .update(input)
        .eq('id', userId)

      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileQueryKey })
      toast.success('Profile updated successfully')
    },
    onError: (error) => {
      console.error('Profile update failed:', error)
      toast.error('Failed to update profile')
    },
  })
}

// ─── Update Notification Preferences (optimistic) ─────────────

interface NotificationPreferences {
  email_summary: boolean
  sms_alerts: boolean
  job_reminders: boolean
  client_reminder_emails?: boolean
}

export function useUpdateNotificationPreferences() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (preferences: NotificationPreferences) => {
      const userId = await getSignedInUserId(supabase)
      if (!userId) {
        throw new Error('Your session expired. Please log in again.')
      }

      const { error } = await supabase
        .from('users')
        .update({ notification_preferences: preferences })
        .eq('id', userId)

      if (error) throw error
    },
    onMutate: async (preferences) => {
      await queryClient.cancelQueries({ queryKey: profileQueryKey })
      const previous = queryClient.getQueryData<UserProfile>(profileQueryKey)

      queryClient.setQueryData<UserProfile>(profileQueryKey, (old) => {
        if (!old) return old
        return { ...old, notification_preferences: preferences }
      })

      return { previous }
    },
    onSuccess: () => {
      toast.success('Preferences saved')
    },
    onError: (error, _vars, context) => {
      console.error('Notification preferences update failed:', error)
      if (context?.previous) {
        queryClient.setQueryData(profileQueryKey, context.previous)
      }
      toast.error('Failed to update preferences')
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: profileQueryKey })
    },
  })
}

// ─── Update Payment Options ───────────────────────────────────

export interface PaymentSettingsInput {
  venmo_username: string | null
  cashapp_cashtag: string | null
  paypal_username: string | null
  payment_url: string | null
}

export function useUpdatePaymentSettings() {
  const supabase = createClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: PaymentSettingsInput) => {
      const userId = await getSignedInUserId(supabase)
      if (!userId) {
        throw new Error('Your session expired. Please log in again.')
      }

      const { error } = await supabase.from('users').update(input).eq('id', userId)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileQueryKey })
      toast.success('Payment options saved')
    },
    onError: (error) => {
      console.error('Payment settings update failed:', error)
      toast.error('Failed to save payment options')
    },
  })
}
