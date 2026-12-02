# Security model

## Admin authentication

The admin dashboard and its data APIs are protected by the Next.js middleware entry point at `src/middleware.ts`.

- Configure `ADMIN_SESSION_TOKEN` as a server-side environment variable with at least 32 random bytes. Generate a value with a cryptographically secure random generator, for example `openssl rand -base64 48`.
- Do not use `NEXT_PUBLIC_ADMIN_TOKEN`. Admin credentials must never be included in the browser bundle.
- `POST /api/login` validates the submitted token on the server and issues a short-lived HMAC-signed session cookie.
- The session cookie is `HttpOnly`, `SameSite=Strict`, `Secure` in production, scoped to `/`, and expires after eight hours. The raw admin token is not stored in the cookie or browser local storage.
- `DELETE /api/login` clears the session cookie.
- Unauthenticated dashboard requests are redirected to `/login`; unauthenticated API requests receive HTTP 401. The login endpoint is the only API path excluded from middleware authentication.

## Supabase credentials

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are public client configuration.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only. It is imported only by `src/lib/supabase/admin.ts`, which is guarded by the Next.js `server-only` package.
- Client-side React Query hooks call authenticated same-origin API routes. They must not import the service-role client.
- The service-role key bypasses Row Level Security. Keep its use limited to the protected server routes and never expose it in client code, logs, source control, or public build artifacts.

## Deployment checklist

1. Set all four variables from `.env.example` in the appropriate local or deployment environment. Keep the service-role key and admin token in server-side secret storage.
2. Run `npm test` and `npm run build`.
3. In a staging environment, verify that `/dashboard`, `/api/admin/data`, `/api/admin/inventory`, and `/api/export` reject requests without a valid session.
4. Verify login, session expiry, and logout; inspect generated client assets to confirm that neither `ADMIN_SESSION_TOKEN` nor `SUPABASE_SERVICE_ROLE_KEY` is present.
5. Review the Supabase RLS policies and migration history before production use. This code-level admin boundary does not replace database policy review.

The existing Supabase Edge Function deployment instructions describe some test-mode endpoints that may accept requests without JWT authentication. Do not treat those test-mode settings as production-safe.
