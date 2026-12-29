import { createBrowserClient } from '@supabase/ssr'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { keepOfflineDayOnlyFor } from '@/lib/offline-day'
import { fetchNoticingPlanEnd } from '@/lib/plan-ended'
import { reportSignedInUser } from '@/lib/session-user'

let client: ReturnType<typeof createBrowserClient> | null = null

export function createClient() {
  if (client) return client

  client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: fetchNoticingPlanEnd } },
  )

  if (typeof window !== 'undefined') {
    client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      const userId = session?.user.id ?? null
      reportSignedInUser(userId)
      keepOfflineDayOnlyFor(userId)
    })
  }

  return client
}

/**
 * The signed-in user's id, read from the session this browser already holds
 * (refreshed first if it has expired). Unlike getUser(), this does not ask
 * the auth server on every save. That check isn't needed here: the database
 * verifies the access token on each request, and row-level security only
 * lets a user write rows whose user_id matches that token.
 * Returns null when nobody is signed in or the session can't be refreshed.
 */
export async function getSignedInUserId(
  supabase: ReturnType<typeof createClient>,
): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) return null
  return data.session.user.id
}