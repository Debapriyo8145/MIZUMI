# MIZUMI Aquatics — Behavioural Commerce Engine
## Phase 0: Repository and Architecture Audit

**Repository:** `Debapriyo8145/MIZUMI`  
**Audited branch:** `feature/analytics-part-03`  
**Audit date:** 24 December 2026  
**Scope:** Read-only inspection of the branch tree and the relevant backend, storefront, admin, model, route, test, and architecture-document files. No application behavior was changed in this audit.

---

## 1. Executive assessment

MIZUMI already has a working **first-party merchandising intelligence foundation**. It should be extended rather than replaced.

The branch contains:
- A consent-gated browser event collector.
- A strict, deduplicated event-ingestion service that derives product and specimen attributes from MongoDB rather than trusting browser-supplied catalogue facts.
- Anonymous visitor identity and authenticated customer linking.
- A customer profile rebuilt from time-decayed behavioural events.
- A deterministic, rules-based automatic ranking engine for products and individual fish specimens.
- A storefront integration that requests automatic catalogue ordering and uses it in related-product displays.
- Admin analytics for paid-order customers, sales, and refunds.
- Unit tests and a GitHub Actions validation workflow for analytics and merchandising code.

However, this is **not yet the complete Behavioural Commerce Engine** described in the implementation brief. The existing ranker personalizes catalogue order; it does not provide a central recommendation orchestrator, compatibility assessment, purchase-intent prediction, product association mining, verified product social proof, bundle optimization, lifecycle prediction, or cart recovery.

**Recommended architectural decision:** retain the current Customer Intelligence, visitor identity, event tracking and Automatic Ranking modules as the shared foundation. Add distinct services only for capabilities that do not exist. Do not create a second event stream, customer profile, visitor identity system, or competing ranker.

## 2. Current architecture

### Existing data foundation

| Area | Existing implementation | Assessment |
|---|---|---|
| Customer identity | `Customer`, `CustomerVisitorIdentity` | Reuse. A visitor ID can be linked to one customer; profile links are bounded. |
| Behavioural events | `CustomerEvent` | Reuse and extend the allowlisted event schema. It has event IDs, visitor/session IDs, product/specimen references, server-derived catalogue attributes, indexes and 180-day TTL. |
| Customer intelligence | `CustomerProfile`, `customerIntelligenceService.js` | Reuse. Stores category, subcategory, species, search, price-tier and overlapping Tier 1/2/3 affinities. |
| Event ingestion | `eventTrackingService.js`, `eventController.js`, `eventRoutes.js` | Reuse. Validates payloads, limits batches, checks identity ownership, deduplicates events and rejects browser-supplied purchase events. |
| Product catalogue | `Product`, `productCategoryController.js` | Reuse. Catalogue specifications are normalized against category-specific fields, but the fields are not yet sufficient for full compatibility checks. |
| Individual specimens | `FishSpecimen`, `fishSpecimenController.js` | Reuse as the source for specimen identity, species, variety, grade, size, availability and care notes. |
| Orders and payments | `Order`, `PaymentTransaction` | Reuse as the future trusted source for purchase, refund and repeat-purchase labels. Payment confirmation is not currently integrated into merchandising signals. |
| Product ranking | `automaticRankingService.js` | Reuse as the existing deterministic ranking component; do not replace it with a parallel ranking service. |
| Admin commercial analytics | `services/analytics/*`, `admin/js/customer-analytics.js` | Reuse for sales/order reporting. This is paid-order customer analytics, not behavioural segmentation or recommendation attribution. |
| Storefront tracking | `js/merchandising-tracking.js` | Reuse and extend. Collection is gated by the browser's optional personalisation preference. |
| Related products | `js/product-view.js` | Preserve markup and placement. It currently uses same-category and general automatic catalogue results rather than complementary-product associations. |
| Cart | `js/cart.js` | Existing cart is browser-local (`localStorage`). It validates stock from the catalogue but is not a server-persisted cart or recovery system. |
| Review media | `ReviewPhoto`, `reviewController.js` | Reuse only for review photographs. It is not a verified product-review/rating data model. |
| Testing | `backend/tests/*`, `backend/ANALYTICS_TESTING.md` | Reuse the existing Node test setup and isolated analytics test database. |

### Main request flow today

1. The browser asks for optional personalisation consent.
2. When granted, `js/merchandising-tracking.js` creates/uses a visitor ID and session ID, links the browser to the signed-in customer where applicable, and queues impressions, clicks, views, searches, wishlist additions and cart additions.
3. `POST /api/v1/events` validates and deduplicates event batches. Product/specimen details are loaded from MongoDB; client-provided category, price and customer identity fields are ignored.
4. `customerIntelligenceService.js` calculates recency-decayed interests and profile affinities.
5. `automaticRankingService.js` combines profile affinity, catalogue completeness, relative in-catalogue price, first-party popularity, freshness and discovery allocation.
6. `GET /api/v1/products?sort=automatic` (and the backwards-compatible `featured` sort) ranks the filtered candidate catalogue before pagination. The specimen catalogue has a corresponding automatic ranking path.
7. Product detail pages reuse that ordering for the existing related-products area.

The current score is rules-based and deterministic. It is not a trained machine-learning model and its output must not be presented as a calibrated purchase probability.

## 3. Capability-by-capability gap analysis

| Requested capability | Current state | Gap / recommended treatment |
|---|---|---|
| 1. Purchase Intent Prediction | **Partial foundation only.** Events are weighted and decayed; product interest is used by ranking. | Add a separate product/customer/session intent service with explicit evidence, recency, intent level and heuristic confidence. Do not label its score a purchase probability. Search relevance needs product-query matching. Add duration/compare signals only when collected reliably. |
| 2. Compatibility Engine | **Missing.** Catalogue metadata exists but no compatibility service or customer aquarium profile exists. | Add structured compatibility data and an optional, customer-supplied aquarium profile. Implement explainable rules and hard exclusions for known incompatibilities. Missing specifications must produce an unknown/uncertain result, never an unsupported compatible claim. |
| 3. Personalized Ranking | **Implemented, version 1.** | Preserve the scoring algorithm and tests. Later integrate recommendation context, compatibility eligibility, product-level intent and measured outcomes through a versioned strategy rather than silently changing current weights. |
| 4. Complementary Recommendations | **Partial storefront placement only.** | Build product associations from trusted paid-order item sets, then validate compatibility and stock before display. Same-category co-viewing is not evidence of a useful complement. |
| 5. Social Proof Engine | **Missing.** `ReviewPhoto` stores image URLs only. | Introduce a real product-review model/process with product identity, customer identity, verified-purchase linkage, rating, review content, moderation and timestamps. Only then calculate Bayesian ratings, recency and confidence. |
| 6. Smart Bundle Optimization | **Missing.** | Build from complementary associations and explicit compatibility checks. Validate component stock and calculate savings from actual current prices; do not invent discounts. |
| 7. Customer Lifecycle Prediction | **Partial data source only.** Orders contain account links and order/payment/refund states. | Build RFM and purchase-interval features from trusted paid orders. Exclude or separately account for cancellations and refunds. No replenishment prediction should be claimed before enough repeat-purchase history exists. |
| 8. Cart Recovery Engine | **Missing.** Cart state currently lives in browser local storage. | Add a consent-aware, server-persisted cart snapshot and abandonment lifecycle before recovery campaigns. Respect communication permissions and provide return-to-cart attribution. |
| 9. Customer Segmentation | **Partial foundation only.** Tier 1/2/3 are independent behavioural affinity scores, not a complete segment system. | Extend profiles with interpretable multi-label segments and RFM/engagement rules. Recalculate from current evidence; keep segments non-exclusive where appropriate. Consider clustering only after enough reliable data exists. |

## 4. Important implementation details and constraints

### Automatic ranking

The current product formula is:

`0.25 × interest + 0.20 × conversion + 0.15 × value + 0.15 × quality + 0.10 × popularity + 0.10 × freshness + 0.05 × discovery`

The product conversion component is intentionally neutral because trusted purchase conversion data is not connected to the ranker. The quality component measures catalogue completeness, not review quality.

Premium specimens use a separate formula. Specimen quality remains neutral until a controlled grading rubric exists; catalogue distinctiveness is explicitly not a biological rarity claim.

The ranker has cold-start handling, deterministic tie-breaking, bounded candidate/event/catalogue reads, in-process caches and newest-first fallback. It also retains out-of-stock catalogue products at the end of ranked catalogue results. A future recommendation service must **filter ineligible/out-of-stock candidates before recommendation ranking**; it must not rely on their being pushed to the end.

### Purchase data

The event model and browser ingestion reject `purchase` and `repeat_purchase` events. The intelligence service reserves weights for those events, but they are not produced by browser tracking. The merchandising documentation states that PhonePe confirmation is not currently connected to the ranker.

The next phase must define a single trusted server-side purchase-event integration from verified order/payment transitions. Browser activity must never be able to create purchase labels. Refund and cancellation transitions must be reflected idempotently so that association mining and lifecycle features do not treat refunded or cancelled orders as ordinary completed purchases.

### Compatibility data

Current animal category fields include scientific name, origin, size, temperament, diet, water temperature, pH range, minimum tank size and care level. Plant fields include growth rate, light, CO₂, placement, temperature and pH. Equipment fields include type, power, voltage, dimensions and a free-text compatibility field.

These are useful catalogue foundations but do not yet provide a complete, normalized compatibility contract. For example, structured water-hardness ranges, adult size, schooling/group requirements, tank dimensions/capacity, equipment flow rate and rated aquarium capacity are not consistently modeled. Compatibility logic should not infer missing facts from product names or unvalidated free text.

### Reviews and social proof

The existing review collection is an image gallery controlled by administrators. It has no rating, product reference, verified buyer reference or review text. It cannot safely support product star ratings, verified-review counts or sentiment scoring.

### Cart and lifecycle

The current cart is localStorage-based. Quantity changes are stock-checked against product details, but cart contents are not persisted by the backend. This prevents reliable cross-device cart recovery and server-side abandonment measurement.

Order and payment records can support lifecycle work, but the event/profile pipeline does not yet receive trusted purchase, refund and repeat-purchase signals.

## 5. API and model gaps

### Existing APIs to preserve

- `POST /api/v1/events`
- `GET /api/v1/events/profile` (authenticated customer)
- `POST /api/v1/events/profile/link` (authenticated customer)
- `GET /api/v1/products?sort=automatic`
- Existing specimen automatic-ranking endpoint
- Existing protected `/api/v1/analytics/*` commercial reporting endpoints

### Missing API capabilities

There are currently no dedicated routes for:
- Product compatibility assessment or customer aquarium-profile management.
- A central recommendation response with recommendation IDs, reasons, placements and strategy metadata.
- Complementary product or bundle retrieval.
- Customer segment/lifecycle access and controlled preference updates.
- Cart persistence, abandonment status or recovery attribution.
- Recommendation impression/click/conversion analytics and engine configuration.

These should be added under the project's existing `/api/v1` conventions, with public versus customer-private versus admin-only access explicitly separated.

### New models likely required

Add only when the corresponding phase is ready:
- `CompatibilityProfile` (or a carefully typed extension to catalogue/customer profile schemas).
- `ProductAssociation` for order-derived item relationships.
- A verified `ProductReview` model; do not repurpose `ReviewPhoto` as a review record.
- `Bundle` for validated bundle definitions and price snapshots.
- `CartRecovery` or an equivalent persistent cart/abandonment record.
- `RecommendationLog` for recommendation ID, candidate/product IDs, placement, strategy version, reasons, timestamps and attributed outcomes.
- An auditable engine-configuration record for sensitive administrator changes.

Do **not** add duplicate Customer, CustomerProfile, CustomerEvent or CustomerVisitorIdentity models.

## 6. Dependency map

```text
CustomerEvent + CustomerVisitorIdentity
                 |
                 v
       Existing CustomerProfile
         |        |         |
         v        v         v
   Purchase    Preference  Segmentation
    Intent      Profiles   + Lifecycle
         |        |         |
         +--------+---------+
                  |
Product + FishSpecimen + structured compatibility data
                  |
Customer-provided aquarium profile
                  |
                  v
          Compatibility Engine
                  |
                  v
Trusted paid orders ---> Product Associations ---> Complementary Products
        |                         |                         |
        v                         v                         v
Lifecycle / RFM              Smart Bundles              Recommendation
                                                        Engine
Verified Product Reviews ---> Social Proof ----------------|
                                                        |
Existing Automatic Ranking ------------------------------|
                                                        v
                                             Personalized Ranking
                                                        |
                                                        v
                                          RecommendationLog + Events
                                                        |
                                                        v
                                                Storefront / Admin
```

The recommendation engine is the orchestration layer. It should obtain candidates, apply stock and compatibility eligibility, attach complement/social-proof/bundle signals, invoke the existing ranking component, diversify results and log the recommendation. The ranker should remain a component, not become a second orchestrator.

## 7. Recommended implementation sequence

### Phase 1 — Shared data foundation and trust boundaries
1. Finalize the unified event taxonomy and extend the existing event model rather than create another stream.
2. Add server-originated, idempotent purchase/refund/cancellation integration from verified order/payment state.
3. Define consent state, withdrawal, retention and profile deletion behavior across both anonymous visitor records and authenticated profiles. Reconcile server enforcement with the current browser-only consent gate and the privacy-policy promise.
4. Add optional, explicitly supplied aquarium-profile data with validation and customer ownership controls.
5. Add tests for identity transitions, consent withdrawal, event deduplication, trusted purchase events and deletion/retention behavior.

### Phase 2 — Core intelligence
1. Build purchase-intent scoring from real product/session evidence with transparent weights, decay, intent bands and heuristic confidence.
2. Extend profile affinities into interpretable, multi-label customer segments.
3. Add structured compatibility profiles and the compatibility rules engine.
4. Keep unknown compatibility distinct from compatible; ensure incompatibility exclusions cannot be overridden by intent or ranking scores.

### Phase 3 — Recommendation decision layer
1. Implement one `recommendationEngine` service.
2. Reuse `automaticRankingService.js` behind that orchestrator.
3. Add recommendation IDs, explanations, strategy versions and `RecommendationLog` attribution.
4. Apply stock/availability and compatibility eligibility before scoring.

### Phase 4 — Discovery and basket value
1. Derive product associations from trusted paid-order baskets.
2. Implement complementary recommendations with compatibility validation.
3. Implement verified-review social proof after the review data model exists.
4. Add bundles with live inventory and auditable, true savings calculations.

### Phase 5 — Retention
1. Build lifecycle/RFM and category-specific replenishment estimates from paid order history.
2. Persist carts server-side and detect abandonment.
3. Add recovery eligibility and campaign attribution only where communication preferences and consent permit.

### Phase 6 — Storefront and admin
1. Integrate homepage, product, category, wishlist and cart placements using existing product-card markup.
2. Add admin recommendation, intent, segment, compatibility, bundle and lifecycle views.
3. Add audited configuration and feature flags; preserve the current catalogue/ranking fallback.

### Phase 7 — Validation and controlled rollout
1. Unit and integration tests for every service and API boundary.
2. Ranking evaluation with time-based splits and real verified labels once available.
3. Measure precision/recall/NDCG, coverage/diversity, compatibility errors and attributed conversions.
4. Roll out behind feature flags and compare against the current ranker before switching defaults.

## 8. Security, privacy, welfare and performance risks

| Priority | Risk | Required mitigation |
|---|---|---|
| Critical | Consent is currently enforced in the browser collector; the public event endpoint does not independently verify a server-side consent record. A direct client can bypass the UI gate. | Add an enforceable consent/withdrawal contract and server-side event eligibility. Do not assume localStorage alone is authoritative. |
| High | Withdrawing consent stops the browser collector, but profile/event deletion and self-service erasure are not implemented. The saved profile can outlive raw event TTL. | Define deletion propagation across events, visitor links, profiles and derived logs, with documented legal retention exceptions. |
| Critical | Compatibility fields are incomplete and partially free text. | Keep missing compatibility unknown; do not market unsupported compatibility. Add structured specifications and conservative rules, especially for live fish welfare. |
| High | Purchase labels are not connected to verified payment outcomes. | Use trusted server-side order/payment transitions and idempotency; never accept purchase events from the browser. |
| High | Recommendation attribution is not available. | Log impressions, clicks, add-to-cart and verified purchases using recommendation IDs and placement metadata. |
| High | Existing ranker can return out-of-stock products at the bottom of catalogue results. | Filter unavailable products before recommendation generation; preserve catalogue availability behavior separately. |
| High | Review photos are not verified ratings or reviews. | Do not display unsupported star ratings, review counts or claims. |
| Medium | Process-local ranking/profile caches and default in-memory rate limiting do not coordinate across multiple backend instances. | Retain for current scale; introduce shared storage/aggregation only after observed traffic justifies it. |
| Medium | Ranking reads and caps are bounded; current event ingestion queries products/specimens per event. | Preserve candidate limits; consider bulk catalogue lookups and pre-aggregated statistics as event volume increases. |
| Medium | Anonymous IDs can be rotated and are browser-scoped; they do not represent a single person across devices. | Keep identity claims modest; merge devices only through authenticated, explicit linking. |
| High | Branch is substantially diverged from main. | Keep implementation on `feature/analytics-part-03`; inspect the one-commit-behind relationship and resolve deliberately before any main-branch integration. |

## 9. Tests and verification status

The branch has relevant tests for:
- Automatic product/specimen ranking, cold-start behavior, discovery allocation, stock ordering and Bayesian conversion smoothing.
- Event payload normalization, server-derived product metadata, deduplication, and rejection of browser-supplied purchase events.
- Customer intelligence calculations and visitor identity authorization.
- Admin authorization, product security and analytics services.

The GitHub Actions workflow `.github/workflows/analytics-validation.yml` is configured to run backend `npm test` and JavaScript syntax checks for the analytics/merchandising files.

**Verification limitation:** this audit inspected the test files and workflow configuration; it did not execute the test suite or confirm the latest GitHub Actions run. MongoDB Atlas index behavior, the real browser consent flow and production-like payment transitions still need environment-level integration verification.

## 10. Branch integration note

The GitHub compare endpoint reports `feature/analytics-part-03` as **723 commits ahead and 1 commit behind `main`** at audit time. This is not a small isolated feature branch. Continue development on the requested branch, but do not merge or rebase automatically. Before production integration, review the one-commit divergence and use a deliberate integration/CI pass.

---

## Phase 0 outcome

The existing event, identity, profile, ranker, product catalogue, order/payment, storefront and test modules provide a substantial reusable base. The largest missing pieces are compatibility, recommendation orchestration/attribution, trusted purchase signals, verified reviews, association mining, bundles, lifecycle services and server-persisted cart recovery.

**Next implementation target:** Phase 1, beginning with the consent/retention contract and trusted server-side purchase-event boundary. These are foundational trust requirements; adding more recommendation algorithms before them would produce attractive scores without reliable labels or defensible data governance.
