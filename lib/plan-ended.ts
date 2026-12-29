/**
 * The database refuses a change with HTTP 402 when the person's trial or plan
 * has ended (see the require_open_plan trigger). This tells the page, which
 * may have been open since before that.
 */
type Listener = () => void

const listeners = new Set<Listener>()

export function onPlanEnded(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const fetchNoticingPlanEnd: typeof fetch = async (input, init) => {
  const response = await fetch(input, init)
  if (response.status === 402) listeners.forEach((listener) => listener())
  return response
}
