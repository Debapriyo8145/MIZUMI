import test from "node:test";
import assert from "node:assert/strict";
import { buildSalesPipeline } from "../services/analytics/salesAnalyticsService.js";

test("sales analytics uses the selected date window", () => {
    const start = new Date("2026-12-01T00:00:00+05:30");
    const end = new Date("2026-12-06T00:00:00+05:30");
    const pipeline = buildSalesPipeline(start, end);
    assert.deepEqual(pipeline[0].$match.createdAt, { $gte: start, $lt: end });
});

test("only paid, non-cancelled orders contribute to sales and product rankings", () => {
    const pipeline = buildSalesPipeline(new Date("2026-12-01"), new Date("2026-12-02"));
    const facet = pipeline.find(stage => stage.$facet).$facet;
    assert.deepEqual(facet.categories[0], { $match: { eligible: true } });
    assert.deepEqual(facet.products[0], { $match: { eligible: true } });
    assert.deepEqual(facet.summary[0].$group.orders.$sum.$cond, ["$eligible", 1, 0]);
    assert.deepEqual(facet.daily[0].$group.orders.$sum.$cond, ["$eligible", 1, 0]);
});

test("refund totals remain visible while net sales exclude ineligible orders", () => {
    const pipeline = buildSalesPipeline(new Date("2026-12-01"), new Date("2026-12-02"));
    const netStage = pipeline.find(stage => stage.$addFields?.netSales);
    const facet = pipeline.find(stage => stage.$facet).$facet;
    assert.equal(netStage.$addFields.netSales.$cond[0], "$eligible");
    assert.equal(facet.summary[0].$group.refunds.$sum, "$refundAmount");
    assert.equal(facet.summary[0].$group.netSales.$sum, "$netSales");
});

test("item-level sales allocate order discounts across products", () => {
    const pipeline = buildSalesPipeline(new Date("2026-12-01"), new Date("2026-12-02"));
    const facet = pipeline.find(stage => stage.$facet).$facet;
    const itemRevenueStage = facet.categories.find(stage => stage.$addFields?.itemRevenue);
    assert.ok(itemRevenueStage);
    assert.equal(itemRevenueStage.$addFields.itemRevenue.$cond[0].$gt[0], "$itemsSubtotal");
});
