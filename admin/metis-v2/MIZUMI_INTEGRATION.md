# MIZUMI integration notes

## Architecture

- Metis v3.6.0 is isolated under `admin/metis-v2`.
- The existing MIZUMI backend, MongoDB models, storefront and legacy admin are preserved.
- Shared authentication/API transport lives in `src-modern/scripts/mizumi/api.js`.
- Shared branding, navigation, session guard and logout handling live in `src-modern/scripts/mizumi/bootstrap.js`.
- Vite runs on port 5501; the backend remains on port 5000 and the storefront remains on port 5500.
- The Index Manager preview uses Vite's same-origin proxy to the storefront during development. Keep the storefront server running on port 5500 when testing that page.

## Migrated page integrations

| Metis page | MIZUMI integration |
|---|---|
| Dashboard | Orders stats, analytics overview, products |
| Products | Admin product APIs, categories, image/gallery upload, archive/restore, shipping configuration |
| Orders | Orders, order stats, status transitions, shipping metadata |
| Analytics | Analytics overview, order stats, monthly target |
| Reports | Sales analytics API |
| Users | Customer analytics and purchase-history API |
| Messages | Contact enquiry list/detail/status/reply/delete APIs |
| Settings | Store settings GET/PUT |
| Shipping | Existing shipping settings and packaging-profile workflows |
| Announcement | Existing announcement API |
| Index Manager | Hero and homepage-content APIs, live section preview |
| Reviews | Existing review APIs and image handling |
| About | Existing About-page content and image APIs |

## Data integrity rules

- The MIZUMI backend remains the source of truth.
- No Metis demo orders, products, customers, revenue, activity or notification counts are used by the migrated pages.
- Order status transitions remain validated by the backend. Shipping prerequisites are shown in the UI where available.
- Product categories and specification fields come from MIZUMI category configuration.
- Live aquatic stock is treated separately from ordinary parcel dimensions; package measurements for live orders are taken after packing.
- Product removal uses the existing archive/restore behavior.
- Customer replies show the backend email-delivery result; saving a reply is not reported as email delivery unless the API confirms it.
- Profit is displayed as unavailable when verified cost coverage is insufficient.
- Unsupported demo actions are removed rather than presented as functional.

## Backend changes in this migration

- Added the Vite development origin on port 5501 to backend CORS.
- Extended analytics date-range support to 90-day and one-year periods, with matching tests.
- No storefront business rules, product/order models or checkout behavior were rewritten.

## Validation

The GitHub Actions workflow runs backend tests and builds the Metis multi-page admin. Continue to run both after changes:

```powershell
cd backend
npm test

cd ../admin/metis-v2
npm run build
```
