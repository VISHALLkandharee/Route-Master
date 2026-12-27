/** Set once per build in next.config.ts. */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? ''

/** True when the site has moved on since this tab was loaded. */
export function isOutdated(loaded: string, live: string | null | undefined): boolean {
  return !!loaded && !!live && loaded !== live
}
