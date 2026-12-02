export const ADMIN_SESSION_COOKIE: string
export const ADMIN_SESSION_MAX_AGE_SECONDS: number

export function createAdminSessionToken(
  secret: string,
  expiresAtSeconds: number
): Promise<string>

export function verifyAdminSessionToken(
  token: string | undefined,
  secret: string | undefined,
  nowSeconds?: number
): Promise<boolean>
