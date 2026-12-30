<div align="center">

# Bozorcha

**A lightweight, self-hosted marketplace for independent sellers.**

[MIT License](LICENSE) · [Release candidate 1.0.0-rc.1](#project-status)

[![CI](https://github.com/Khayom1/bozorcha/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Khayom1/bozorcha/actions)

[Getting started](#getting-started) · [Features](#features) · [Architecture](#architecture) · [Testing](#testing-and-launch-readiness) · [Roadmap](#roadmap)

</div>

> **Project status:** 1.0.0-rc.1. Bozorcha is a release candidate, not a production-verified marketplace. The frontend needs its own configured Supabase backend to accept orders.

Bozorcha brings buyers, local businesses and marketplace operators into one self-hosted web application. Its goal is to make independent selling straightforward, especially in multilingual and mobile-first communities. The interface is Tajik-first with English and Russian language options, payment-on-delivery order flows and an uncomplicated deployment model.

## Features

| For buyers | For sellers | For marketplace operators |
| --- | --- | --- |
| Browse approved shops and active products | Apply to open a shop | Approve or suspend shops |
| Search the loaded product catalog | Add and edit products, prices and stock | Oversee marketplace orders |
| Group a cart by seller | Manage the shop's orders | Manage access with role-based database policies |
| Sign in by email and place cash-on-delivery orders | Confirm, ship, fulfill or cancel eligible orders | Use a dedicated Supabase project |
| View purchase history and cancel pending orders | Retain separate inventory and order records | Review readiness before public operation |

### Project status

| Capability | Current status |
| --- | --- |
| Tajik, English and Russian interfaces | Tajik is the default; choose English or Russian from the language menu. |
| Uzbek and additional languages | Planned, subject to demand and testing |
| Payment timing | Due on delivery; no integrated payment gateway |
| Currency | TJS |
| Product images, payment gateway, carrier integration, automated tax | Not available in this release candidate |
| Public marketplace operation | Not production-verified |

Interface languages and English documentation are separate. The language choice is stored locally and changes controlled interface labels, not seller-entered content or product listings. Server diagnostics and date formatting may still follow their original language or browser settings. [Three-language CI run 52011209279](https://github.com/Khayom1/bozorcha/actions/runs/52011209279) passed 25 Node.js tests and three synthetic Chromium tests for source revision `0715a4dd2d8770fdb9b58dc1c120e9064ede93ca`, covering stored language preference, checkout retry and catalog limit notices. These tests do not verify a live backend or production checkout.

## Getting started

### 1. Run the frontend locally

Requirements: Git, Node.js 22 (for local checks) and Python 3 (for the local static server). No npm package dependencies are required.

```sh
git clone https://github.com/Khayom1/bozorcha.git
cd bozorcha
python3 -m http.server 8080 --bind 127.0.0.1 --directory web
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). With the default blank configuration, you should see a setup notice rather than a working marketplace. Press Ctrl+C to stop the local server. The existing `npm start` shortcut also serves `web/` with Python 3; the explicit loopback command above keeps this local setup on your computer.

### 2. Configure your own backend

Follow the full [installation guide](INSTALL.md):

1. Create a **new, dedicated** Supabase project. Do not run the installer on an existing production schema.
2. Run [`supabase/install.sql`](supabase/install.sql) once in the Supabase SQL Editor and configure email/password authentication, confirmation and redirects as documented.
3. Set the project URL and public publishable key (or legacy anon key) in [`web/config.js`](web/config.js). Never put a secret or service-role key in frontend files.
4. Create and verify the administrator account using the installation guide. Check SMTP, rate limits, and HTTPS before preparing a public environment.

Use the HTTPS Supabase project origin, not the dashboard URL or a path such as `/rest/v1`; this is different from the local frontend URL. Host the public frontend over HTTPS. A blank-config static preview is not a sales platform.

## Architecture

```text
Buyer / Seller / Administrator
             |
    Browser (HTML, CSS, JS)
             |
       Supabase API & Auth
             |
  PostgreSQL policies + functions
             |
 Shops / Products / Orders / Items
```

The browser uses standard HTML, CSS and JavaScript without an npm runtime dependency. Checkout is currently one explicit form and order per seller, not a single submission across multiple sellers. Supabase provides email authentication and API access; PostgreSQL validates order prices, quantities, ownership, stock and permitted status transitions. Row-level security and explicit database grants control access. These are designed safeguards, not a claim of completed security validation.

## Testing and launch readiness

With Node.js 22, run:

```sh
npm run check
npm test
```

These checks cover the local code, not live account or checkout flows. [Hosted CI run 51236024393](https://github.com/Khayom1/bozorcha/actions/runs/51236024393) passed these checks at commit `8f368f27b228985924dd4d36e15cd02b133f5153`. See [TESTING.md](TESTING.md) for verification steps; unrun staging checks are not passes.

**Current regression evidence (source, not production):** [main CI 52354206889](https://github.com/Khayom1/bozorcha/actions/runs/52354206889) passed 25 Node and four synthetic Chromium cases at `1db6ac60c743649d63ed0099d7b4c026d65ae127`, including full order references. [Checkout candidate push CI 52425149526](https://github.com/Khayom1/bozorcha/actions/runs/52425149526) passed 48 Node and five pinned synthetic Chromium cases at `0d665b2c30073243077f4621940de5b76da08996`, including same-seller isolation, explicit retry, other-seller edits and three-language interactions at 320/1024 px. [Post-merge main CI 52581177499](https://github.com/Khayom1/bozorcha/actions/runs/52581177499) then passed the same 48 Node and five synthetic Chromium tests at `e9a1f30ed4c05ab2c4bc5a77f29e5c032d84d0f6`. This verifies the source, not a live backend or production operation.

**Checkout recovery:** Orders are submitted separately per seller. While a checkout is pending, its seller group is locked; other seller groups can still be edited. If the response is interrupted or malformed, the outcome is unknown. Check your order history and current account before acting on an unknown outcome. An explicit **Retry same request** sends the original request ID, items and contact fields; it does not automatically resubmit or change the attempted data. A valid acknowledgement updates only the originating seller group and does not require a successful history read. The browser preserves unsent fields in the other seller groups during quantity edits and same-cart rerenders. It does not promise durable contact drafts across navigation or reload.

**Session-only order receipts:** Following a valid acknowledgement, the cart shows **Orders accepted in this session** with the seller label and a read-only, full order UUID. An accepted reference remains available when another seller’s outcome is unknown and when the cart is empty. Select the left-to-right field with the keyboard (for example, Tab and Ctrl+A on desktop) to copy the complete reference. The seller label comes from the catalog at acknowledgement, with the shop ID as a fallback. These references and labels are held only in page memory and cleared on an observed account or authentication-generation change or page reload. They are not durable purchase history, checkout request IDs, or authorization tokens. Use the correct account’s purchase history to confirm remote order status; an unknown outcome remains unresolved, and explicit retry still sends the original request.

**Receipt regression evidence:** [Corrected #22 push CI 52626308460](https://github.com/Khayom1/bozorcha/actions/runs/52626308460) passed 50 Node and six pinned synthetic Chromium tests at `0ced4d7b5a0cffa2ff3dd1f0c30f4c709800bb4c`; [PR CI 52626315034](https://github.com/Khayom1/bozorcha/actions/runs/52626315034) passed the same checks on its corresponding merge tree. Coverage includes both seller completion orders, exact explicit retry, account-generation isolation, three interface languages, 320/1024 px layouts, keyboard selection and reload. This is historical candidate source evidence; check CI on the current revision for integrated-tree results. It is not independent backend, physical-device, screen-reader or production verification.

**Session changes and seller refresh:** Asynchronous responses from an earlier authentication generation, including reauthentication as the same account, are not applied to the new session. A buyer with an unresolved prior attempt is held from new checkout in the current page session. This hold is in memory, not durable across reloads; confirm the remote order outcome with the correct account before trying again after reopening. If a seller product save succeeds but refreshing the seller list fails, **Retry refresh** rereads the list rather than repeating the write. These browser-side safeguards do not cancel an already-sent request or establish server idempotency, authorization, affected rows, stock consistency, or actual remote acceptance. Rehearse these cases in a dedicated disposable test backend before production use.

Before a public launch, rehearse the complete workflow in a **new, disposable** Supabase project using synthetic information and separate buyer and seller accounts. Verify authorization boundaries, duplicate requests, cancellation, stock restoration, order fulfillment, email delivery and backups. Production readiness also requires a privacy notice and support process.

**Known limits:** Catalog requests fetch up to 1,000 approved shops and separately up to 1,000 active products; a product whose shop is outside the loaded set may not appear. Dashboard product/shop lists request up to 1,000 each, and each buyer/seller/admin history requests up to 100 recent visible orders. These are request limits, not database capacity limits. Order cards use a compact eight-character prefix for scanning. Expand Show full order reference to select the full, read-only order ID from the existing visible record. The prefix is not guaranteed unique; the full ID is not a checkout request ID and does not grant access to other orders. Search filters loaded records only; pagination is not available today. No automatic tax calculation, image upload, payment integration or carrier integration is included. Do not use real customer information for release-candidate tests.

## Roadmap

These are proposed development goals, not shipped features.

- **Discovery:** scalable catalog pagination, meaningful filters, accessible product images and a polished mobile layout.
- **Languages:** deepen Tajik, English and Russian buyer, seller and operator flows, then evaluate additional locales such as Uzbek. Preserve Tajik as the default and validate each locale independently.
- **Reliability:** clearer checkout, reusable contact entry with explicit per-seller confirmation, order status, delivery and cancellation workflows; robust synthetic and staging verification.
- **Trust:** seller profiles, order-linked reviews and moderation, with transparent data and accessibility standards.
- **Differentiation:** lightweight low-bandwidth shopping, multilingual search and local cash-on-delivery workflows that work well across Central Asian communities.

## Contributing and security

Improvements, translations and bug reports are welcome. Describe the scenario, steps to reproduce, expected behavior and observed behavior. Keep pull requests focused, and use synthetic data in tests and screenshots. Run the checks above and describe untested areas.

Report security concerns privately according to [SECURITY.md](SECURITY.md). Never include customer personal information, authentication credentials, tokens or private keys in issues, logs or screenshots.

## License

Bozorcha is developed by **VEYROST** and licensed under the [MIT License](LICENSE).
