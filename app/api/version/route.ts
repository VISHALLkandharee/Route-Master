import { NextResponse } from 'next/server'
import { APP_VERSION } from '@/lib/app-version'

// Made once per build, so an open tab can ask which version is live now.
export const dynamic = 'force-static'

export function GET() {
  return NextResponse.json({ version: APP_VERSION })
}
