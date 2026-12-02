import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from '../src/lib/admin-auth.js'

const secret = 'test-admin-secret-with-at-least-32-bytes-123456'
const now = 1_800_000_000

test('creates a signed session without embedding the raw admin secret', async () => {
  const token = await createAdminSessionToken(
    secret,
    now + ADMIN_SESSION_MAX_AGE_SECONDS
  )

  assert.notEqual(token, secret)
  assert.match(token, /^\d{10}\.[A-Za-z0-9_-]{43}$/)
  assert.equal(
    await verifyAdminSessionToken(token, secret, now),
    true
  )
})

test('rejects a session signed with a different secret', async () => {
  const token = await createAdminSessionToken(
    secret,
    now + ADMIN_SESSION_MAX_AGE_SECONDS
  )

  assert.equal(
    await verifyAdminSessionToken(token, 'different-secret-with-at-least-32-bytes-123', now),
    false
  )
})

test('rejects expired sessions', async () => {
  const token = await createAdminSessionToken(secret, now)

  assert.equal(await verifyAdminSessionToken(token, secret, now), false)
})

test('rejects sessions whose expiry exceeds the maximum lifetime', async () => {
  const token = await createAdminSessionToken(
    secret,
    now + ADMIN_SESSION_MAX_AGE_SECONDS + 1
  )

  assert.equal(await verifyAdminSessionToken(token, secret, now), false)
})

test('rejects tampered signatures and malformed input', async () => {
  const token = await createAdminSessionToken(
    secret,
    now + ADMIN_SESSION_MAX_AGE_SECONDS
  )
  const last = token.at(-1)
  const tampered = token.slice(0, -1) + (last === 'A' ? 'B' : 'A')

  assert.equal(await verifyAdminSessionToken(tampered, secret, now), false)
  assert.equal(await verifyAdminSessionToken('not-a-session', secret, now), false)
  assert.equal(await verifyAdminSessionToken(token, undefined, now), false)
})

test('requires a sufficiently long signing secret', async () => {
  await assert.rejects(
    createAdminSessionToken('too-short', now + ADMIN_SESSION_MAX_AGE_SECONDS),
    /at least 32 bytes/
  )
})
