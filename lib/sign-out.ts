import type { AuthChangeEvent } from '@supabase/supabase-js'
import { toast } from 'sonner'
import type { createClient } from '@/lib/supabase/client'

type BrowserClient = ReturnType<typeof createClient>

/**
 * A full page load, not a router push. The router remembers where a page sent
 * us: opening /login while signed in goes to /dashboard, and a push would
 * follow that memory straight back. A load also drops every client and job
 * this tab holds in memory.
 */
function goToLogin() {
  window.location.replace('/login')
}

/**
 * Only this project's cookie counts: after a move to another Supabase project,
 * the old project's cookie can stay in the browser, and nobody is signed in by it.
 */
function hasSession(): boolean {
  const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]
  return new RegExp(`(^|; )sb-${project}-auth-token(\\.\\d+)?=`).test(document.cookie)
}

/** Signs out on this device only. Returns false when it couldn't, and says so. */
export async function signOut(supabase: BrowserClient): Promise<boolean> {
  const notice = toast.loading('Signing out...')
  // Also clears the stops kept for offline use (see lib/supabase/client.ts).
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) {
    toast.error("Couldn't sign out. Check your signal and try again.", { id: notice })
    return false
  }
  goToLogin()
  return true
}

/**
 * Leaves the signed-in pages when the session ends here or in another tab, and
 * when the Back button brings back a page the browser kept from before.
 */
export function leaveWhenSignedOut(supabase: BrowserClient): () => void {
  const { data } = supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
    if (event === 'SIGNED_OUT') goToLogin()
  })
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted && !hasSession()) goToLogin()
  }
  window.addEventListener('pageshow', onPageShow)
  return () => {
    data.subscription.unsubscribe()
    window.removeEventListener('pageshow', onPageShow)
  }
}
