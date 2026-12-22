# Install Bozorcha

Use a NEW dedicated Supabase project; do not run the installer over existing production schemas. Back up first. Run `supabase/install.sql` once in SQL Editor. Enable email/password auth, configure site URL and allowed redirects, configure SMTP for production and leave email verification enabled. Sign up with the administrator's email and confirm it. In SQL Editor, inspect the user ID in Authentication > Users, then execute `insert into bz_private.admins(user_id) values ('YOUR_VERIFIED_USER_UUID');` using the actual UUID. Never grant this role to an unverified account.

Set `url` and `key` in `web/config.js` using the project's public publishable key (legacy anon supported); never use a service-role or secret key. Serve `web/` over HTTPS on any static host. Local: `npm start` (Python 3 required); visit http://localhost:8080. `npm run check` and `npm test` require Node 22. No npm dependencies.

Before public launch: run two seller and two buyer accounts through signup, approval, product creation, checkout, cancellation, stock restoration, cross-account access denial, duplicate request handling, and order fulfillment. Check Supabase advisors and auth rate limits. Configure backups, privacy notice, and support. Cash on delivery only. No automatic deployment is configured.

## List limits and pagination

The current web app requests up to:

- **1,000 rows per catalog request:** up to 1,000 approved shops and, separately, up to 1,000 active products. A product appears only if its shop is in the loaded shop list. Catalog search filters these loaded rows; it does not search additional pages.
- **1,000 rows per dashboard list:** products for the seller's shop, and shops in the administration view.
- **100 rows per order history view:** each buyer, seller, and administrator view requests up to the 100 most recent orders visible to that account.

These are request limits, not limits on how much data the database can store. The web app does not offer pagination for these lists. Review expected staging volumes against these limits and implement pagination before relying on access to records beyond the first response.

Prior version remains in Git history. This installer uses new bz_ tables and does not migrate legacy records.
