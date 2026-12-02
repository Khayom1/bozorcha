import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminSessionToken,
} from '@/lib/admin-auth.js'

export const runtime = 'nodejs'

function matchesAdminSecret(candidate: string, expected: string) {
  const candidateBytes = Buffer.from(candidate, 'utf8')
  const expectedBytes = Buffer.from(expected, 'utf8')

  return (
    candidateBytes.byteLength === expectedBytes.byteLength &&
    timingSafeEqual(candidateBytes, expectedBytes)
  )
}

export async function POST(request: NextRequest) {
  const expectedToken = process.env.ADMIN_SESSION_TOKEN

  if (!expectedToken || Buffer.byteLength(expectedToken, 'utf8') < 32) {
    return NextResponse.json(
      { error: 'Admin login is not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const candidate =
    body && typeof body === 'object' && 'token' in body &&
    typeof body.token === 'string'
      ? body.token
      : ''

  if (
    candidate.length === 0 ||
    Buffer.byteLength(candidate, 'utf8') > 512 ||
    !matchesAdminSecret(candidate, expectedToken)
  ) {
    return NextResponse.json(
      { error: 'Invalid access token' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const expiresAtSeconds =
    Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SECONDS
  const sessionToken = await createAdminSessionToken(
    expectedToken,
    expiresAtSeconds
  )

  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } }
  )
  response.cookies.set(ADMIN_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  })

  return response
}

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } }
  )
  response.cookies.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  })

  return response
}
