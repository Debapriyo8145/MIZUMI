# MIZUMI Customer Intelligence and Automatic Ranking

This document describes the first-party customer profile and automatic merchandising engine, strategy version 1.

## Customer intelligence inputs

The storefront records first-party activity only after the visitor grants optional merchandising-personalisation consent. The server derives product/specimen attributes from MongoDB; browser-supplied category, species, price, care, grade and quality claims are ignored.

A visitor ID may be linked to one customer account through the authenticated `POST /api/v1/events/profile/link` route. A unique `CustomerVisitorIdentity` record prevents one browser identity from being attached to two accounts. When a visitor is linked for the first time, their prior anonymous activity is recalculated into the account profile. Anonymous activity from another device is not merged until that browser is also linked after sign-in.

Ranking reads the customer cookie only when the current consented browser ID is linked to that same customer. Guest requests cannot use a visitor ID already linked to an account. The visitor ID header is sent by the storefront only when personalisation consent is granted.

### Behaviour event weights and half-lives

| Event | Weight | Half-life |
|---|---:|---:|
| Product/specimen impression | 1 | 7 days |
| Product/specimen click | 2 | 7 days |
| Product/specimen detail view | 3 | 7 days |
| Product/specimen search | 4 | 14 days |
| Wishlist addition | 6 | 30 days |
| Cart addition | 8 | 14 days |
| Confirmed purchase | 12 | 90 days |
| Repeat purchase | 15 | 90 days |

Purchase and repeat-purchase weights are reserved for a trusted backend purchase integration. The current event schema and browser ingestion endpoint do not accept purchase events.

Each event's effective weight is:

`effectiveWeight = eventWeight × 0.5 ^ (eventAgeDays / eventHalfLifeDays)`

The profile retains category, subcategory, species, search-term, relative-price and independent Tier 1/2/3 affinities. The tier scores are behavioural signals, not permanent customer labels. A customer may have overlapping Tier 1, Tier 2 and Tier 3 scores. Location, inferred income, gender and other sensitive personal attributes are not used.

Tier signals are conservative heuristics from recorded behaviour: beginner/starter/hardy searches and explicit care information support Tier 3; equipment upgrades, aquascaping, advanced searches and browsing multiple varieties support Tier 2; individual premium-specimen activity and explicit collector/show-grade/rare searches support Tier 1. The default Product care value of "Beginner" is ignored when no explicit care-level information is supplied, preventing the schema default from misclassifying customers.

## Main Shop scoring

For active products, the scoring formula is:

`Score = 0.25I + 0.20C + 0.15V + 0.15Q + 0.10P + 0.10R + 0.05D`

| Factor | Weight | Version 1 treatment |
|---|---:|---|
| I — Interest match | 25% | Customer category, subcategory, scientific species, search and Tier 1/2/3 affinity |
| C — Conversion | 20% | Bayesian-smoothed verified paid-order count relative to consented first-party impressions; neutral at 50 when the candidate set has no verified sales |
| V — Value for money | 15% | Relative in-catalogue price position balanced with product information quality; uses same subcategory when at least three comparable items exist, otherwise category |
| Q — Product quality/information | 15% | Primary/gallery photos, description completeness, category specifications, explicit care data and size |
| P — Popularity | 10% | Weighted first-party impressions, clicks, detail views, wishlists and cart additions, with event-specific decay |
| R — Freshness | 10% | Exponential age decay with a 45-day time constant |
| D — Discovery | 5% | New-arrival and low-exposure bonus, reduced for products recently shown to the same customer/browser |

Conversion uses distinct product-containing orders from the `Order` collection only when `paymentStatus` is `paid`, `orderStatus` is not `cancelled`, and a related `PaymentTransaction` is `success` or `partially_refunded` with a server-set `lastVerifiedAt` timestamp and a positive unrefunded balance. Multiple units or duplicate lines for the same product in one order count as one product purchase. Fully refunded orders are excluded. The aggregation is cached for five minutes and uses the same 45-day measurement window as global engagement. The conversion score remains neutral at 50 unless the filtered candidate set contains at least one qualifying verified product purchase; each product also needs at least 50 observed impressions, and impossible purchase counts greater than impressions are rejected as neutral.

The score applies Bayesian smoothing with a configurable 2% prior rate and a prior strength of 50 impressions. The 2% value is a neutral smoothing prior, not a claim about MIZUMI's measured conversion rate. Impressions are consent-gated first-party events, while paid orders are transactional records; therefore this is an **observed conversion proxy on the consented impression sample**, not a representative store-wide conversion rate or calibrated purchase probability. Wishlist and cart events are never treated as completed purchases. Browser event ingestion continues to reject purchase events.

Product quality is a catalogue completeness score, not a customer-review score. The current ReviewPhoto collection contains review images, not verified product rating data, so no rating score is invented. Value is relative only to MIZUMI's own current catalogue; it is not a competitor-price or market-value claim.

Out-of-stock products remain visible when requested by the existing availability filter, but automatic ranking places them after available stock. Products marked inactive are not included by the existing product query. Product ranking is performed over the complete filtered result set before pagination. A filtered candidate set above 10,000 uses deterministic newest-first fallback instead of partial ranking.

## Discovery allocation

Within each block of up to ten ranked available products, the ranker targets this allocation:

- 6 highest-ranked products.
- 2 relevant, low-exposure products (normally no more than three recorded impressions in the global lookback window).
- 1 new arrival (within 21 days).
- 1 alternative category. On a category-filtered page this becomes an alternative subcategory; Premium Specimens use a different species when available.

The allocation is deterministic. A slot falls back to the next best unused product when the requested candidate type is not available. Repeated impressions for the same visitor/item/day are counted once for popularity, reducing refresh inflation. Products seen by the same customer/browser in the last seven days receive a discovery penalty and are excluded from the underexposed and new-arrival slots where alternatives exist.

This is a controlled discovery target, not a forced 6/2/1/1 ratio when the catalogue does not contain enough eligible alternatives.

## Premium Specimens scoring

Published and available individual specimens use a separate scoring formula:

`Score = 0.25I + 0.25Q + 0.15U + 0.15M + 0.10V + 0.10D`

| Factor | Weight | Version 1 treatment |
|---|---:|---|
| I — Customer interest | 25% | Species, premium-specimen category, search terms and Tier 1/2 affinity; Tier 3 is not aggressively pushed |
| Q — Verified specimen quality | 25% | Neutral 50 until a controlled, verified grading rubric exists |
| U — Uniqueness | 15% | Catalogue distinctiveness proxy from species/variety frequency, not a biological rarity claim |
| M — Media/documentation | 15% | Images, video, specimen ID, species, size, sex, description and care notes |
| V — Value | 10% | Relative in-catalogue price position within available premium specimens |
| D — Discovery | 10% | New-arrival/low-exposure bonus, reduced for recently shown items |

The `FishSpecimen.grade` field is free text, not a calibrated quality scale. Version 1 does not convert labels such as "Premium" or "Show Grade" into numerical quality. Q remains 50 until the business defines a controlled scale and a verified assessment process. U is only relative to the specimens currently listed by MIZUMI; it is not evidence of biological scarcity or market rarity.

Specimens with statuses other than `available`, or that are not published, are excluded before ranking. Availability is fetched fresh on every catalogue request; the cache stores engagement statistics only.

## API and storefront behaviour

- `GET /api/v1/products?sort=automatic` — automatic Main Shop ordering.
- `GET /api/v1/products?sort=featured` — backwards-compatible alias for automatic ordering.
- `GET /api/v1/specimens?sort=automatic` — automatic Premium Specimens ordering.
- Explicit newest, price-low, price-high and alphabetical product sorts continue to bypass automatic ranking.
- Specimen newest, price-low and price-high sorts continue to bypass automatic ranking.

The home page, shop page, product suggestions/related products and Premium Specimens page send the visitor ID only when consent has been granted and include the customer cookie when present. API ranking responses are marked `private, no-store` and vary on both `Cookie` and `X-MIZUMI-Visitor-Id`.

## Refresh and operational limits

- Customer-profile reads use the saved profile for up to 30 seconds; stale profiles are rebuilt from first-party events.
- Anonymous browser profiles are held in process memory for 15 seconds.
- Global engagement statistics are lazily refreshed after a five-minute in-process cache TTL, keyed by the candidate ID set.
- Catalogue price distributions and currently eligible specimen/product records are read fresh for ranking. No Redis service or external analytics SDK is required.
- The popularity query is bounded to 20,000 recent event rows per candidate set; price/catalogue lookups are bounded to 7,000 records per model.
- These process-local caches are not shared across multiple backend instances. A persistent scheduled aggregation worker and shared cache are later scaling work, not part of version 1.

## Known limitations and next work

- The ranker now reads verified purchase outcomes from paid orders joined to successful PhonePe `PaymentTransaction` records. However, PhonePe payment initiation/confirmation is still not connected in this branch, and `createOrder` fails closed with HTTP 503. Until a trusted payment flow creates server-verified transactions and marks orders paid, conversion remains neutral. Purchase and repeat-purchase event weights remain reserved; browser events cannot create them.
- Conversion uses consented first-party impressions as its denominator. Treat it as a directional observed proxy, not a fully representative store-wide conversion rate, until consented impression coverage and attribution are measured.
- There is no verified customer product-rating model. Product Q uses catalogue completeness, not review sentiment.
- Specimen quality grading is not calibrated. Premium Q is neutral; no biological rarity is inferred.
- Value scores compare MIZUMI catalogue prices only and should not be represented as market-value analysis.
- The current engine is deterministic and rules-based, not a trained recommendation model.
- A Merchandising Intelligence admin panel, score explanations and business controls remain a separate next phase.
- Live MongoDB Atlas index/migration behaviour and real-browser consent flows still require deployment-environment verification.
