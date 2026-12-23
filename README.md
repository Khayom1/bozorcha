# Bozorcha

Open-source multi-vendor marketplace by VEYROST. MIT licensed.

**1.0.0-rc.1 — release candidate; not yet production-verified.**

Buyer: catalog, cart per seller, email authentication, cash-on-delivery orders, order history and pending-order cancellation. Seller: shop application, product editing, stock and order management. Administrator: shop approval/suspension and order oversight. PostgreSQL validates prices, quantities, ownership and status transitions.

## Setup and verification

Use a new, dedicated Supabase project as described in [INSTALL.md](INSTALL.md). Run `npm run check` and `npm test` with Node.js 22 to check the local code. These checks do not verify checkout or account behavior against a configured Supabase project. Before public launch, complete the two-buyer, two-seller staging checks in the installation guide.

## Release candidate limits

No paid license key. No payment gateway, shipping carrier integration, image upload or automated tax calculation in this candidate. No demo sales data.
