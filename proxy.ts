import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { getSubscriptionAccess } from '@/lib/subscription-access'

const PROTECTED_ROUTES = ['/dashboard', '/onboarding']
const AUTH_ROUTES = ['/login', '/signup']

function isPath(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`)
}

export async function proxy(request: NextRequest) {
  const { supabaseResponse, userId, supabase } = await updateSession(request)
  const path = request.nextUrl.pathname
  const isProtectedRoute = PROTECTED_ROUTES.some((route) => isPath(path, route))
  const isAuthRoute = AUTH_ROUTES.some((route) => isPath(path, route))

  if (isProtectedRoute && !userId) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (isAuthRoute && userId) {
    const { data: profile } = await supabase
      .from('users')
      .select('onboarding_completed')
      .eq('id', userId)
      .maybeSingle()

    // Keep the auth page available if the profile is still being created or
    // cannot be read. Redirecting straight to /dashboard can form a loop when
    // the dashboard layout cannot load that profile.
    if (profile) {
      return NextResponse.redirect(
        new URL(profile.onboarding_completed ? '/dashboard' : '/onboarding', request.url),
      )
    }
  }

  // Keep billing settings reachable so users can resolve account issues.
  if (
    userId &&
    isPath(path, '/dashboard') &&
    !isPath(path, '/dashboard/settings')
  ) {
    const access = await getSubscriptionAccess(supabase, userId)

    if (access.status === 'blocked') {
      // Settings says which page didn't open. /dashboard itself names none:
      // that is where signing in leads.
      const from = path.split('/')[2]
      return NextResponse.redirect(
        new URL(`/dashboard/settings?upgrade=true${from ? `&from=${encodeURIComponent(from)}` : ''}`, request.url),
      )
    }

    if (access.status === 'unavailable') {
      return NextResponse.redirect(
        new URL('/dashboard/settings?billing=unavailable', request.url),
      )
    }
  }

  return supabaseResponse
}

// Run only where a sign-in check changes what happens: the signed-in app and
// the login/signup pages (which send signed-in users onward). Public pages,
// static files and /api/* skip it; every API route checks sign-in itself, and
// the browser's Supabase client keeps its own session fresh.
export const config = {
  matcher: ['/dashboard/:path*', '/onboarding/:path*', '/login', '/signup'],
}
