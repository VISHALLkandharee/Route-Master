/**
 * Tells the app when the signed-in person changes, so data cached for one
 * account is never shown to the next one using the same tab.
 */
type Listener = () => void

/** Calls back only when the user id differs from the last one seen. */
export function createUserChangeTracker(onChange: Listener) {
  // undefined: nothing seen yet, so the first report is not a change.
  let last: string | null | undefined
  return (userId: string | null) => {
    const changed = last !== undefined && last !== userId
    last = userId
    if (changed) onChange()
  }
}

const listeners = new Set<Listener>()

/** Run a callback on sign-out, and when a different person signs in. */
export function onSignedInUserChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Reports the current user id. Called by the browser's Supabase client. */
export const reportSignedInUser = createUserChangeTracker(() => {
  listeners.forEach((listener) => listener())
})
