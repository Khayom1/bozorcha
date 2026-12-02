import { NextRequest, NextResponse } from 'next/server'
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionToken,
} from './lib/admin-auth.js'

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname.replace(/\/$/, '')

  // Login must remain reachable so a user can establish a session.
  if (pathname === '/api/login') {
    return NextResponse.next()
  }

  const secret = process.env.ADMIN_SESSION_TOKEN
  const sessionToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value
  const isAuthorized = await verifyAdminSessionToken(sessionToken, secret)

  if (isAuthorized) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      {
        status: 401,
        headers: { 'Cache-Control': 'no-store' },
      }
    )
  }

  const loginUrl = request.nextUrl.clone()
  loginUrl.pathname = '/login'
  loginUrl.search = ''
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
}
