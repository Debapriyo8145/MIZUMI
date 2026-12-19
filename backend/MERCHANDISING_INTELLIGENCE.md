# MIZUMI Customer Intelligence

This document describes the first-party customer-intelligence profile used by the automatic merchandising engine.

## Data flow

1. The storefront records events only after a visitor allows optional product-personalisation tracking.
2. The backend derives category, subcategory, species and item price from the current MongoDB Product or FishSpecimen record. Browser-supplied values are not treated as authoritative.
3. A visitor identifier is linked to a customer account only through the authenticated `POST /api/v1/events/profile/link` endpoint.
4. A unique `CustomerVisitorIdentity` record ensures that one browser identifier belongs to only one customer account.
5. When a browser is linked for the first time, the service recalculates the account profile using the anonymous event history for that visitor identifier.
6. `GET /api/v1/events/profile` recalculates and returns the authenticated customer's current profile.

Anonymous event history from different devices is not merged unless each browser is explicitly linked by the signed-in customer. The system does not use email or phone matching to merge anonymous histories.

## Scoring

The profile uses a 180-day event window and a 30-day recency half-life:

`decay = 0.5 ^ (eventAgeDays / 30)`

Base event weights:

| Signal | Weight |
|---|---:|
| Product impression | 0.12 |
| Product click | 0.40 |
| Product detail view | 1.00 |
| Wishlist addition | 1.80 |
| Cart addition | 2.60 |
| Specimen impression | 0.15 |
| Specimen click | 0.50 |
| Specimen detail view | 1.20 |
| Product search | 0.55 |
| Specimen search | 0.65 |

Category, subcategory and species scores are weighted by event intent and recency. Search terms are tokenised from the already-redacted search query.

## Price-tier affinity

The three price affinities are `budget`, `standard` and `premium`. Their boundaries are relative to the active, in-stock catalogue within the same category. Categories with fewer than three active prices fall back to the wider catalogue distribution.

The lower and upper boundaries use the one-third and two-thirds quantiles. The algorithm does not use fixed rupee thresholds. If fewer than three catalogue prices are available, tier affinity remains unknown (zero signal) rather than guessing.

Prices are captured by the backend at event time. Product price changes do not rewrite existing event snapshots. Recalculation compares those event-time prices with the current catalogue distribution; a later ranking phase may choose to persist versioned price-band snapshots if historical tier stability is required.

## API

- `POST /api/v1/events` — consent-gated, rate-limited batch event ingestion.
- `POST /api/v1/events/profile/link` — authenticated browser-identity link and anonymous-history merge.
- `GET /api/v1/events/profile` — authenticated profile retrieval and recalculation.

The profile API never returns raw event records, customer contact fields or other customers' profiles.

## Known limitations

- The PhonePe payment confirmation path is not active in this branch. Purchase behaviour is deliberately excluded and `purchaseSignalsAvailable` remains false.
- Quality grades and specimen rarity have not been converted into verified numerical data. No such scores are inferred.
- Anonymous history cannot be merged across devices without the user signing in on each device.
- Raw CustomerEvent records expire after 180 days. The profile is a derived summary and needs a separate retention/deletion policy when customer-account deletion is implemented.
- The current ranking engine has not yet been built. The next phase should call the recalculation service before using customer affinities for recommendations.
