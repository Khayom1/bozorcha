# Bozorcha release-candidate checks

Record the commit SHA, date, environment, and outcome for each group. Mark checks you could not run as **not run**. A pass in one group does not establish a pass in the next. Use synthetic account and order details in test evidence; never include keys, tokens, or customer data.

## 1. Local code checks

- With Node.js 22, run `npm run check` and `npm test`. Record their results or link the matching CI run.
- If you also test with browser fixtures or a local database, label that evidence separately. Neither the Node suite nor simulated responses verify a configured Supabase project.

## 2. Disposable Supabase staging

- Start with a new dedicated Supabase project and follow [INSTALL.md](INSTALL.md). Do not run the installer against an existing production schema.
- Use two synthetic buyers, two synthetic sellers, and a verified staging administrator. Use separate browser sessions for the actors.
- Confirm sign-up, shop approval, product creation, and each buyer’s and seller’s own order views.
- Place test orders only. Verify separate per-seller carts, cash-on-delivery checkout, duplicate request handling, order fulfillment, and cancellation with the expected stock restoration.
- Record the scenario and observed result. Treat unrun cases as missing coverage, not passes.

## 3. Production readiness

- Review the staging results and resolve any unmet launch criteria from [INSTALL.md](INSTALL.md).
- Verify the production setup separately: HTTPS and auth redirects, email delivery and rate limits, backups, privacy notice, and support. Review intended volumes against the current list limits. Use [SECURITY.md](SECURITY.md) for security reporting.
- Do not label a candidate production-verified on the strength of local or disposable staging results alone.
