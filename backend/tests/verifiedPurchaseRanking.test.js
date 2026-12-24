import test from "node:test";
import assert from "node:assert/strict";
import {
    buildProductPerformanceMap,
    buildVerifiedProductPurchasePipeline,
    calculateBayesianConversionScore
} from "../services/merchandising/automaticRankingService.js";

const productId = "64b000000000000000000001";
const now = new Date("2026-12-24T12:00:00.000Z");
const since = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);

test("verified purchase aggregation only accepts paid, non-cancelled orders", () => {
    const pipeline = buildVerifiedProductPurchasePipeline([productId], since, now, "paymenttransactions");

    assert.equal(pipeline[0].$match.paymentStatus, "paid");
    assert.equal(pipeline[0].$match.orderStatus.$ne, "cancelled");
    assert.equal(String(pipeline[0].$match["items.product"].$in[0]), productId);
});

test("verified purchase aggregation requires a server-verified payment transaction", () => {
    const pipeline = buildVerifiedProductPurchasePipeline([productId], since, now);
    const lookup = pipeline[1].$lookup;

    assert.equal(lookup.from, "paymenttransactions");
    const conditions = lookup.pipeline[0].$match.$expr.$and;

    const lookupVariable = "$" + "$orderId";
    assert.ok(conditions.some(condition =>
        condition.$eq?.[0] === "$order" && condition.$eq?.[1] === lookupVariable));
    assert.ok(conditions.some(condition => condition.$in?.[0] === "$status" &&
        condition.$in[1].includes("success") &&
        condition.$in[1].includes("partially_refunded")));
    assert.ok(conditions.some(condition => condition.$eq?.[0]?.$type === "$lastVerifiedAt"));
    assert.ok(conditions.some(condition => condition.$lt?.[0]?.$ifNull?.[0] === "$refundedAmount"));
    assert.deepEqual(pipeline.at(-2).$group.orderIds, { $addToSet: "$_id" });
});

test("product performance uses observed impressions and distinct verified paid-order counts", () => {
    const performance = buildProductPerformanceMap(
        [productId],
        new Map([[productId, { impressions: 80, score: 100 }]]),
        new Map([[productId, 4]]),
        true
    );

    assert.deepEqual(performance.get(productId), {
        impressions: 80,
        purchases: 4,
        verified: true
    });

    const conversion = calculateBayesianConversionScore(performance.get(productId));
    const noPurchaseConversion = calculateBayesianConversionScore({
        impressions: 80, purchases: 0, verified: true
    });
    assert.ok(conversion > noPurchaseConversion);
});

test("conversion remains neutral when the verified payment pipeline has no data", () => {
    const performance = buildProductPerformanceMap(
        [productId],
        new Map([[productId, { impressions: 250 }]]),
        new Map(),
        false
    );

    assert.equal(calculateBayesianConversionScore(performance.get(productId)), 50);
});

test("conversion remains neutral until impression sample threshold is met", () => {
    assert.equal(calculateBayesianConversionScore({
        impressions: 49, purchases: 5, verified: true
    }), 50);
});

test("untrusted purchase counts cannot exceed observed impressions and affect ranking", () => {
    assert.equal(calculateBayesianConversionScore({
        impressions: 50, purchases: 51, verified: true
    }), 50);
});
