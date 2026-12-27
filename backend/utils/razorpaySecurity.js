import crypto from "node:crypto";
export function createRazorpayPaymentSignature(orderId, paymentId, secret) {
    return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}
export function verifyRazorpayPaymentSignature(orderId, paymentId, signature, secret) {
    if (![orderId, paymentId, signature, secret].every(value => typeof value === "string" && value.length > 0)) return false;
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
    const expected = Buffer.from(createRazorpayPaymentSignature(orderId, paymentId, secret), "hex");
    const supplied = Buffer.from(signature, "hex");
    return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}
export function verifyRazorpayWebhookSignature(rawBody, signature, secret) {
    if (!Buffer.isBuffer(rawBody) || !rawBody.length || typeof signature !== "string" ||
        !/^[a-f0-9]{64}$/i.test(signature) || typeof secret !== "string" || !secret) return false;
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
    const supplied = Buffer.from(signature, "hex");
    return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}
