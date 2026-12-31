# Install Bozorcha

Use a NEW dedicated Supabase project; do not run the installer over existing production schemas. Back up first. Run `supabase/install.sql` once in SQL Editor. Enable email/password auth, configure site URL and allowed redirects, configure SMTP for production and leave email verification enabled. Sign up with the administrator's email and confirm it. In SQL Editor, inspect the user ID in Authentication > Users, then execute `insert into bz_private.admins(user_id) values ('YOUR_VERIFIED_USER_UUID');` using the actual UUID. Never grant this role to an unverified account.

## Configure the browser app

In `web/config.js`, set `url` to the HTTPS project origin (not the dashboard URL or a path such as `/rest/v1`) and `key` to the project's public publishable key. Legacy anon keys are also supported. Never use a service-role or secret key in this browser file.

```js
export const config = {
  url: 'https://bozorcha-example.invalid',
  key: 'sb_publishable_REPLACE_ME'
};
```

Both values are placeholders. Replace them with the values from your new project; these examples do not connect to a service.

## Run locally

With Python 3, run this from the repository root:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory web
```

Open http://127.0.0.1:8080. With the original empty configuration, the browser shows a setup notice rather than a catalog. Use HTTPS when hosting `web/` publicly. The `npm start` shortcut also uses Python 3 and requires npm. Run `npm run check` and `npm test` with Node.js 22. No npm dependencies are needed.

Before public launch: run two seller and two buyer accounts through signup, approval, product creation, checkout, cancellation, stock restoration, cross-account access denial, duplicate request handling, and order fulfillment. Check Supabase advisors and auth rate limits. Configure backups, privacy notice, and support. Cash on delivery only. Catalog/administration lists currently capped at 1000 rows; order history at 100. Add pagination for high-volume stores. No automatic deployment is configured.

Prior version remains in Git history. This installer uses new bz_ tables and does not migrate legacy records.
