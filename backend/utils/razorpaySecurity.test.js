import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createRazorpayPaymentSignature, verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from "./razorpaySecurity.js";

test("Razorpay payment signature verifies using provider order ID", () => {
    const signature = createRazorpayPaymentSignature("order_test_123", "pay_test_456", "test_secret");
    assert.equal(verifyRazorpayPaymentSignature("order_test_123", "pay_test_456", signature, "test_secret"), true);
});
test("Razorpay payment signature rejects altered values", () => {
    const signature = createRazorpayPaymentSignature("order_test_123", "pay_test_456", "test_secret");
    assert.equal(verifyRazorpayPaymentSignature("order_other", "pay_test_456", signature, "test_secret"), false);
    assert.equal(verifyRazorpayPaymentSignature("order_test_123", "pay_other", signature, "test_secret"), false);
    assert.equal(verifyRazorpayPaymentSignature("order_test_123", "pay_test_456", "bad", "test_secret"), false);
    assert.equal(verifyRazorpayPaymentSignature("order_test_123", "pay_test_456", signature, "wrong_secret"), false);
});
test("Razorpay webhook signature validates exact raw request bytes", () => {
    const body = Buffer.from(JSON.stringify({ event: "payment.captured" }));
    const signature = crypto.createHmac("sha256", "webhook_secret").update(body).digest("hex");
    assert.equal(verifyRazorpayWebhookSignature(body, signature, "webhook_secret"), true);
    assert.equal(verifyRazorpayWebhookSignature(Buffer.from("{}"), signature, "webhook_secret"), false);
    assert.equal(verifyRazorpayWebhookSignature(body, signature, "wrong_secret"), false);
});
