export const ADMIN_SESSION_COOKIE = 'bozorcha_admin_session'
export const ADMIN_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60

const encoder = new TextEncoder()

function subtleCrypto() {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto is required for admin session signing')
  }

  return globalThis.crypto.subtle
}

function encodeBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)

  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function decodeBase64Url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null

  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const binary = atob(padded)
    const decoded = Uint8Array.from(
      binary,
      (character) => character.charCodeAt(0)
    )

    // Reject alternate, non-canonical encodings of the same signature bytes.
    return encodeBase64Url(decoded) === value ? decoded : null
  } catch {
    return null
  }
}

/**
 * Create an expiring, HMAC-signed session token. The raw admin secret is never
 * placed in the browser cookie.
 *
 * @param {string} secret
 * @param {number} expiresAtSeconds
 * @returns {Promise<string>}
 */
export async function createAdminSessionToken(secret, expiresAtSeconds) {
  if (typeof secret !== 'string' || encoder.encode(secret).byteLength < 32) {
    throw new Error('ADMIN_SESSION_TOKEN must contain at least 32 bytes')
  }

  if (!Number.isSafeInteger(expiresAtSeconds) || expiresAtSeconds <= 0) {
    throw new Error('A valid session expiry is required')
  }

  const subtle = subtleCrypto()
  const key = await subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const payload = encoder.encode(`bozorcha-admin-session:v1:${expiresAtSeconds}`)
  const signature = await subtle.sign('HMAC', key, payload)

  return `${expiresAtSeconds}.${encodeBase64Url(new Uint8Array(signature))}`
}

/**
 * Verify an HMAC-signed admin session and enforce its eight-hour lifetime.
 *
 * @param {string | undefined} token
 * @param {string | undefined} secret
 * @param {number} [nowSeconds]
 * @returns {Promise<boolean>}
 */
export async function verifyAdminSessionToken(
  token,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000)
) {
  if (
    typeof token !== 'string' ||
    typeof secret !== 'string' ||
    encoder.encode(secret).byteLength < 32 ||
    !Number.isSafeInteger(nowSeconds)
  ) {
    return false
  }

  const match = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token)
  if (!match) return false

  const expiresAtSeconds = Number(match[1])
  if (
    !Number.isSafeInteger(expiresAtSeconds) ||
    expiresAtSeconds <= nowSeconds ||
    expiresAtSeconds > nowSeconds + ADMIN_SESSION_MAX_AGE_SECONDS
  ) {
    return false
  }

  const signature = decodeBase64Url(match[2])
  if (!signature || signature.byteLength !== 32) return false

  try {
    const subtle = subtleCrypto()
    const key = await subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    )
    const payload = encoder.encode(
      `bozorcha-admin-session:v1:${expiresAtSeconds}`
    )

    return await subtle.verify('HMAC', key, signature, payload)
  } catch {
    return false
  }
}
