import test from "node:test";
import assert from "node:assert/strict";
import { buildCustomerGroupingPipeline } from "../services/analytics/customerAnalyticsService.js";

test("customer analytics only starts from successful, non-cancelled orders", () => {
    const start = new Date("2026-12-01T00:00:00+05:30");
    const end = new Date("2026-12-06T00:00:00+05:30");
    const pipeline = buildCustomerGroupingPipeline(start, end);
    assert.deepEqual(pipeline[0].$match, {
        paymentStatus: "paid",
        orderStatus: { $ne: "cancelled" }
    });
});

test("customers are grouped by normalized email, then phone, then account ID", () => {
    const pipeline = buildCustomerGroupingPipeline(new Date("2026-12-01"), new Date("2026-12-02"));
    const keyStage = pipeline.find(stage => stage.$addFields?.customerKey);
    const branches = keyStage.$addFields.customerKey.$switch.branches;
    assert.match(JSON.stringify(branches[0]), /customer\.email/);
    assert.match(JSON.stringify(branches[1]), /customer\.phone/);
    assert.match(JSON.stringify(branches[1]), /\$regexFindAll/);
    assert.match(JSON.stringify(branches[1]), /\$\$value/);
    assert.match(JSON.stringify(branches[1]), /\$\$this\.match/);
    assert.doesNotMatch(JSON.stringify(pipeline), /\$regexReplace/);
    assert.match(JSON.stringify(branches[2]), /customerAccount/);
});

test("new and returning customer classification uses the selected date window", () => {
    const start = new Date("2026-12-01T00:00:00+05:30");
    const end = new Date("2026-12-06T00:00:00+05:30");
    const pipeline = buildCustomerGroupingPipeline(start, end);
    const stage = pipeline.find(item => item.$addFields?.isNewCustomer);
    assert.deepEqual(stage.$addFields.isNewCustomer.$and, [
        { $gte: ["$firstOrderAt", start] },
        { $lt: ["$firstOrderAt", end] }
    ]);
    assert.deepEqual(stage.$addFields.isReturningCustomer.$lt, ["$firstOrderAt", start]);
});

test("lifetime and selected-period metrics track paid orders and subtract recorded refunds", () => {
    const pipeline = buildCustomerGroupingPipeline(new Date("2026-12-01"), new Date("2026-12-02"));
    const group = pipeline.find(stage => stage.$group).$group;
    assert.equal(group.lifetimeOrders.$sum, 1);
    assert.equal(group.lifetimeRefunds.$sum, "$refundAmount");
    assert.equal(group.lifetimeNet.$sum, "$netTotal");
    assert.equal(group.periodOrders.$sum.$cond[0].$and[0].$gte[0], "$createdAt");
    assert.equal(group.periodNet.$sum.$cond[1], "$netTotal");
});
