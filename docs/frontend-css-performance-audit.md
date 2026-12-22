# MIZUMI Frontend CSS & Asset Performance Audit

**Branch:** `feature/analytics-part-03`  
**Audit baseline:** branch head `5a94085cf5625ab053518ef939f7495d49d20435`  
**Post-change CSS audit:** `1e0d6015b277176e380a0b7e7be9fa93ef3b9096`  
**Asset URL build token:** `20261222-01`

## Scope and constraints

This audit optimizes stylesheet dependencies, duplicate CSS, static compression and cache policy. No product/business logic, API endpoint, database schema, product-card geometry, colours, typography, responsive layout or interaction code was intentionally changed.

The static storefront is served separately from the Express backend. `backend/app.js` exposes API routes and a static `/uploads/products` directory; it does not serve the customer HTML/CSS bundle. The Hostinger root `.htaccess` is therefore the correct place for frontend static-asset compression and caching. Existing Express upload caching was left unchanged.

## Page-to-stylesheet dependency map

Local paths below are relative to the page directory. All local CSS and JavaScript references in the 35 active HTML pages now carry `?v=20261222-01`. External Google Fonts, Bootstrap and Font Awesome references are unchanged except the Admin Login font request consolidation noted below.

### Customer-facing pages

| Page | Local CSS dependencies |
|---|---|
| `404.html` | `css/404.css`, `css/site-buttons.css` |
| `index.html` | `css/style.css`, `css/account-nav.css`, `css/merchandising-consent.css`, `css/site-buttons.css` |
| `shop.html` | `css/style.css`, `css/shop-page.css`, `css/account-nav.css`, `css/merchandising-consent.css`, `css/site-buttons.css` |
| `premium-specimens.html` | `css/premium-specimens.css`, `css/merchandising-consent.css`, `css/site-buttons.css` |
| `product_view.html` | `css/style.css`, `css/account-nav.css`, `css/product-view.css`, `css/merchandising-consent.css`, `css/site-buttons.css` |
| `about.html` | `css/style.css`, `css/account-nav.css`, `css/about.css`, `css/site-buttons.css` |
| `services.html` | `css/style.css`, `css/services-page.css`, `css/account-nav.css`, `css/site-buttons.css` |
| `contact.html` | `css/style.css`, `css/contact-page.css`, `css/account-nav.css`, `css/site-buttons.css` |
| `cart.html` | `css/style.css`, `css/cart-page.css`, `css/account-nav.css`, `css/site-buttons.css` |
| `checkout.html` | `css/style.css`, `css/checkout.css`, `css/account-nav.css`, `css/site-buttons.css` |
| `account.html` | `css/style.css`, `css/account-page.css`, `css/account-nav.css`, `css/site-buttons.css` |
| `wishlist.html` | `css/style.css`, `css/wishlist-page.css`, `css/account-nav.css`, `css/merchandising-consent.css`, `css/site-buttons.css` |
| `privacy.html` | `css/policy-pages.css`, `css/merchandising-consent.css`, `css/site-buttons.css` |
| `terms.html` | `css/policy-pages.css`, `css/site-buttons.css` |
| `refund-policy.html` | `css/policy-pages.css`, `css/site-buttons.css` |
| `shipping-policy.html` | `css/style.css`, `css/shipping-policy.css`, `css/site-buttons.css` |
| `verify-email.html` | `css/site-buttons.css`; page-specific critical styles remain inline |

### Admin pages

Authenticated admin pages intentionally do not load customer-facing CSS.

| Page | Local CSS dependencies |
|---|---|
| `admin/login.html` | `css/admin.css` |
| `admin/index.html` | `css/dashboard.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/dashboard-redesign.css`, `css/admin-unified-ui.css` |
| `admin/about.html` | `css/dashboard.css`, `css/about-manager.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/analytics.html` | `css/dashboard.css`, `css/analytics.css`, `css/analytics-overview.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/announcement.html` | `css/dashboard.css`, `css/announcement.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/calendar.html` | `css/dashboard.css`, `css/calendar.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/catalog-details.html` | `css/dashboard.css`, `css/catalog-details.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/catalog-upload.html` | `css/dashboard.css`, `css/catalog-upload.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/customer-analytics.html` | `css/dashboard.css`, `css/analytics.css`, `css/customer-analytics.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/index-manager.html` | `css/dashboard.css`, `css/index-manager.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/messages.html` | `css/dashboard.css`, `css/messages.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/orders.html` | `css/dashboard.css`, `css/orders.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/products.html` | `css/dashboard.css`, `css/products.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/reviews.html` | `css/dashboard.css`, `css/reviews.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/sales-analytics.html` | `css/dashboard.css`, `css/analytics.css`, `css/sales-analytics.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/settings.html` | `css/dashboard.css`, `css/settings.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/shipping.html` | `css/dashboard.css`, `css/shipping.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css` |
| `admin/specimens.html` | `css/dashboard.css`, `css/admin-theme.css`, `css/admin-dark-theme.css`, `css/admin-unified-ui.css`, `css/specimens.css` |

## Architecture and changes

### Before

- `css/style.css` acted as the common storefront stylesheet and contained both shared rules and home/storefront sections.
- Page-specific CSS files repeated a number of shared rules already present in `css/style.css`.
- Three policy documents embedded essentially the same policy-page CSS inline and also downloaded the full shared `css/style.css`.
- `admin/login.html` requested two Google Fonts stylesheets that both requested DM Sans.

### After

- Existing global and page-specific CSS architecture is retained to avoid a risky cascade rewrite.
- New `css/policy-pages.css` holds the policy document foundation, shared policy styles and mobile policy navigation. The three policy documents now load this focused stylesheet instead of `css/style.css` and no longer duplicate the policy CSS inline.
- Exact repeated rule blocks were removed from the later-loaded page stylesheets only when selector, media context and declarations matched an earlier stylesheet on that same page.
- Unreferenced `css/shop-product-link.css` was removed after checking the active pages and retained backup Shop page; its rules are already provided by the live Shop/shared stylesheets.
- Admin Login now uses one combined Google Fonts stylesheet request for Cormorant Garamond, DM Sans and Playfair Display.
- Local CSS and JS URLs across all 35 active HTML documents carry the build token `v=20261222-01`.

### Exact duplicate CSS removed

| Stylesheet | Duplicate rule blocks removed | File-size reduction |
|---|---:|---:|
| `css/shop-page.css` | 57 | 8,147 bytes |
| `css/product-view.css` | 45 | 6,480 bytes |
| `css/wishlist-page.css` | 45 | 6,480 bytes |
| `admin/css/messages.css` | 1 | 340 bytes |
| `admin/css/orders.css` | 12 | 1,110 bytes |
| `admin/css/products.css` | 7 | 929 bytes |
| **Total** | **167** | **23,486 bytes** |

The Shop, Product Details and Wishlist duplicate rules were checked against the earlier-loaded `css/style.css`; admin duplicates were checked against the earlier-loaded `admin/css/dashboard.css`. No CSS selector was removed solely because a static scan failed to find it.

## Raw CSS size measurements

Measured from Git tree file sizes, before vs after this change:

| Metric | Before | After |
|---|---:|---:|
| Total tracked CSS bytes | 637,719 | 618,455 |
| Net reduction | — | **19,264 bytes (3.02%)** |

The repository-wide total includes backup CSS assets that are not part of active page loads. The total reconciles as 23,486 bytes of duplicate rules removed, 388 bytes of unreferenced CSS deleted and a 4,610-byte shared policy stylesheet added.

### Focused page-level reductions

| Stylesheet | Before | After | Saved |
|---|---:|---:|---:|
| `css/shop-page.css` | 28,487 | 20,340 | 8,147 |
| `css/product-view.css` | 17,668 | 11,188 | 6,480 |
| `css/wishlist-page.css` | 12,908 | 6,428 | 6,480 |
| `admin/css/messages.css` | 26,484 | 26,144 | 340 |
| `admin/css/orders.css` | 46,540 | 45,430 | 1,110 |
| `admin/css/products.css` | 35,171 | 34,242 | 929 |

For a direct uncached load of Privacy, Terms or Refund Policy, replacing the 68,384-byte global stylesheet plus repeated inline policy CSS with the 4,610-byte policy stylesheet reduces raw first-party CSS/inline-style bytes by approximately 65.5 KB per page. If `css/style.css` is already cached from another page in the same browsing session, the incremental transfer saving is smaller; the policy page also avoids parsing unrelated global CSS.

CSS request count is unchanged on the three policy pages (the global stylesheet is replaced by one focused stylesheet). Admin Login drops one external Google Fonts CSS request.

## Compression and caching configuration

The root `.htaccess` now:

- Uses Apache Brotli compression for text-based responses when `mod_brotli` is available.
- Uses gzip through `mod_deflate` only when Brotli is unavailable.
- Excludes raster images and already-compressed font formats from dynamic compression.
- Sets HTML to `Cache-Control: no-cache, must-revalidate`.
- Sets versioned CSS/JS to `public, max-age=31536000, immutable`.
- Sets image assets to a 7-day cache with stale-while-revalidate.
- Sets font assets to a 7-day revalidating cache.

**Deployment rule:** when a local CSS or JS file changes, update the `v=` build token in the affected HTML references. HTML itself must not be marked immutable.

Apache's Brotli module uses the `BROTLI_COMPRESS` output filter and `mod_deflate` provides gzip through the `DEFLATE` filter. Both modules add `Vary: Accept-Encoding` for proxy correctness. See [Apache mod_brotli](https://httpd.apache.org/docs/current/mod/mod_brotli.html), [Apache mod_deflate](https://httpd.apache.org/docs/current/mod/mod_deflate.html) and [Apache mod_headers](https://httpd.apache.org/docs/current/mod/mod_headers.html).

## Verification and limitations

Completed in this environment:

- Audited local stylesheet dependencies across 35 active customer and admin HTML pages.
- Verified no duplicate local stylesheet link exists in the audited pages.
- Verified all directly referenced local CSS/JS URLs have the version token `v=20261222-01`.
- Verified the three policy pages use the shared policy stylesheet and no longer reference `css/style.css`.
- Verified changed CSS files have balanced braces, closed comments and closed strings.
- Verified removed duplicate rules were exact matches to rules in an earlier-loaded stylesheet.
- Verified the Express backend is API/upload serving and did not modify routes, middleware, models or API behavior.

Not verified here:

- Live Brotli/gzip `Content-Encoding` headers and cache headers on Hostinger; module availability is guarded in `.htaccess`, but the deployed host must be tested.
- Browser DevTools transfer sizes, Lighthouse, unused-CSS coverage, CLS or before/after network waterfalls.
- Full desktop/mobile visual regression in a live browser. Static CSS syntax and dependency checks passed, but they do not replace real-browser testing.

The shared `css/style.css` remains a relatively large 68 KB storefront dependency because it still supplies shared navigation/layout and components used across many pages. A further split of home-only CSS should be done only with browser-level regression coverage; it was not attempted in this pass to protect the existing UI.
