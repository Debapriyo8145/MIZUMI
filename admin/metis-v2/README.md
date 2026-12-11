# MIZUMI Admin — Metis v3.6.0

The Metis v3.6.0 source is vendored here as the replacement administration UI for MIZUMI Aquatics. The original admin and storefront remain in the repository; this migration does not delete or rewrite them.

## Local development

Requirements: Node.js 20.19+, 22.13+, or 24+.

1. Start the MIZUMI Express backend on port 5000.
2. Start the existing storefront on port 5500.
3. In this directory run:

```powershell
npm ci
npm run dev
```

Open the Vite admin at `http://localhost:5501`. The Index Manager's same-origin preview proxy requires the storefront to be running on port 5500. The Vite preview server uses port 5502.

## Build

```powershell
npm run build
```

The multi-page production build is written to `dist-modern/`.

## MIZUMI-integrated sections

- Overview dashboard — live products, sales, order status and inventory indicators.
- Products — MIZUMI catalogue APIs, category-specific specifications, archive/restore, primary and gallery image uploads, shipping type, package dimensions and packaging profiles.
- Orders — live order search/filter/pagination, validated status transitions, shipping details, purchase history and invoice printing.
- Business Analytics — overview, revenue trends, refund totals, profit-coverage status and monthly sales target.
- Sales Analytics — paid sales, product/category performance, supported date ranges and CSV/JSON exports.
- Customer Analytics — new/returning customers, customer value and purchase history.
- Customer Inbox — contact enquiries, read/replied states and email replies.
- Shipping — existing shipping settings, courier services and packaging profiles.
- Announcement, Homepage Content, Reviews and About managers — existing MIZUMI content-management workflows inside the Metis shell.
- Store Settings — live store details, address, hours, social links and checkout configuration.

## Authentication and API

Migrated pages use the shared client at `src-modern/scripts/mizumi/api.js`. It calls the existing `/api/v1` backend and attaches the MIZUMI admin JWT stored in session storage. A `meta[name="mizumi-api-base"]` tag can override the default API base URL when deploying to a different environment.

Do not expose a migrated page as production-ready if it still contains template sample data or demo mutations. The MIZUMI-integrated pages above use live backend data; unlinked Metis demonstration pages remain template source only.
