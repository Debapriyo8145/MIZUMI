import Razorpay from "razorpay";
import Order from "../models/Order.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import { syncCustomerRecognition } from "../services/customerRecognitionService.js";
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from "../utils/razorpaySecurity.js";

const sendError = (res, status, message) => res.status(status).json({ success: false, message });
function getRazorpayClient() {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) throw new Error("RAZORPAY_NOT_CONFIGURED");
    return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

async function markCapturedPayment({ providerOrderId, payment }) {
    const transaction = await PaymentTransaction.findOne({ gateway: "razorpay", providerOrderId });
    if (!transaction) throw new Error("PAYMENT_TRANSACTION_NOT_FOUND");
    if (payment.order_id !== transaction.providerOrderId || payment.currency !== transaction.currency ||
        Number(payment.amount) !== Number(transaction.amountPaise) || payment.status !== "captured") {
        throw new Error("PAYMENT_DETAILS_MISMATCH");
    }
    const order = await Order.findById(transaction.order);
    if (!order) throw new Error("MIZUMI_ORDER_NOT_FOUND");

    // Atomic conditional update prevents callback/webhook races from duplicating paid history.
    if (order.paymentStatus !== "paid") {
        const update = order.orderStatus === "cancelled"
            ? {
                $set: { paymentStatus: "paid", refundStatus: "requires_review", refundAmount: Number(order.total || 0) },
                $push: { statusHistory: { status: "cancelled", note: "Payment was captured after cancellation. Manual refund review is required." } }
            }
            : {
                $set: {
                    paymentStatus: "paid",
                    ...(order.shippingStatus === "quoted" ? { shippingStatus: "confirmed" } : {})
                },
                $push: { statusHistory: { status: order.orderStatus, note: "Razorpay payment captured and verified by MIZUMI. The checkout shipping quote is confirmed because the customer paid the displayed shipping charge." } }
            };
        await Order.updateOne({ _id: order._id, paymentStatus: { $ne: "paid" } }, update);
    }
    if (transaction.status !== "success") {
        transaction.providerTransactionId = payment.id;
        transaction.status = "success";
        transaction.lastVerifiedAt = new Date();
        transaction.paymentInstrument = {
            method: payment.method || "", bank: payment.bank || "",
            wallet: payment.wallet || "", vpa: payment.vpa || ""
        };
        await transaction.save();
    }

    const savedOrder = await Order.findById(order._id);
    if (savedOrder?.customerAccount) {
        try {
            await syncCustomerRecognition(savedOrder.customerAccount, { assignEarlySupporter: true });
        } catch (recognitionError) {
            // Recognition must never make a successfully verified payment fail.
            console.error("Customer recognition sync after payment failed:", recognitionError);
        }
    }
    return { transaction, order: savedOrder };
}

export const verifyRazorpayPayment = async (req, res) => {
    try {
        const { razorpay_order_id: providerOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
        if (![providerOrderId, paymentId, signature].every(value => typeof value === "string" && value.length > 0 && value.length <= 200)) {
            return sendError(res, 400, "Invalid Razorpay verification details.");
        }
        const transaction = await PaymentTransaction.findOne({ gateway: "razorpay", providerOrderId });
        if (!transaction) return sendError(res, 404, "Payment transaction not found.");
        const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
        if (!secret) return sendError(res, 503, "Payment verification is temporarily unavailable.");
        if (!verifyRazorpayPaymentSignature(transaction.providerOrderId, paymentId, signature, secret)) {
            return sendError(res, 400, "Payment signature verification failed.");
        }
        const payment = await getRazorpayClient().payments.fetch(paymentId);
        const result = await markCapturedPayment({ providerOrderId, payment });
        return res.status(200).json({
            success: true,
            paymentStatus: result.order?.paymentStatus || "pending",
            message: result.order?.paymentStatus === "paid" ? "Payment verified successfully." : "Payment has not been captured yet. Please wait for confirmation.",
            order: result.order
        });
    } catch (error) {
        if (["PAYMENT_TRANSACTION_NOT_FOUND", "MIZUMI_ORDER_NOT_FOUND"].includes(error.message)) return sendError(res, 404, "The related MIZUMI order or payment was not found.");
        if (error.message === "PAYMENT_DETAILS_MISMATCH") return sendError(res, 409, "Razorpay payment details do not match this order or are not captured.");
        if (error.message === "RAZORPAY_NOT_CONFIGURED") return sendError(res, 503, "Payment verification is not configured.");
        console.error("Razorpay payment verification error:", error);
        return sendError(res, 502, "Unable to verify payment with Razorpay. Please contact MIZUMI support before retrying.");
    }
};

export const handleRazorpayWebhook = async (req, res) => {
    try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
        if (!webhookSecret) return sendError(res, 503, "Razorpay webhook is not configured.");
        if (!verifyRazorpayWebhookSignature(req.rawBody, req.get("x-razorpay-signature"), webhookSecret)) {
            return sendError(res, 400, "Invalid Razorpay webhook signature.");
        }
        const event = req.body;
        const eventId = req.get("x-razorpay-event-id") || "";
        if (!event || typeof event.event !== "string") return sendError(res, 400, "Invalid Razorpay webhook payload.");

        if (event.event === "payment.captured" || event.event === "order.paid") {
            const payment = event.payload?.payment?.entity;
            const providerOrderId = payment?.order_id;
            if (!payment || !providerOrderId) return sendError(res, 400, "Razorpay webhook is missing payment details.");
            const transaction = await PaymentTransaction.findOne({ gateway: "razorpay", providerOrderId });
            if (!transaction) return res.status(200).json({ success: true, ignored: true });
            if (transaction.status === "success" && (!eventId || transaction.webhookEventId === eventId)) {
                return res.status(200).json({ success: true, duplicate: true });
            }
            await markCapturedPayment({ providerOrderId, payment });
            await PaymentTransaction.updateOne(
                { _id: transaction._id },
                { $set: { webhookReceivedAt: new Date(), ...(eventId ? { webhookEventId: eventId } : {}) } }
            );
        } else if (event.event === "payment.failed") {
            const payment = event.payload?.payment?.entity;
            if (payment?.order_id) {
                await PaymentTransaction.updateOne(
                    { gateway: "razorpay", providerOrderId: payment.order_id, status: { $ne: "success" } },
                    { $set: {
                        failureCode: String(payment.error_code || "").slice(0, 100),
                        failureMessage: String(payment.error_description || "Payment attempt failed.").slice(0, 500),
                        webhookReceivedAt: new Date(),
                        ...(eventId ? { webhookEventId: eventId } : {})
                    } }
                );
            }
        }
        return res.status(200).json({ success: true, received: true });
    } catch (error) {
        if (error.message === "PAYMENT_DETAILS_MISMATCH") return sendError(res, 409, "Razorpay webhook payment details do not match the MIZUMI order.");
        console.error("Razorpay webhook error:", error);
        return sendError(res, 500, "Unable to process Razorpay webhook.");
    }
};
