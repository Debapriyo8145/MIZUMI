import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import { sendOrderCancellationEmail } from "../config/mailer.js";

export const PENDING_ORDER_EXPIRY_MS = 3 * 24 * 60 * 60 * 1000;
export const PENDING_ORDER_EXPIRY_INTERVAL_MS = 60 * 1000;
const BATCH_SIZE = 25;
const EMAIL_RETRY_DELAY_MS = 15 * 60 * 1000;
const AUTO_CANCEL_REASON = "Automatically cancelled because the order was not accepted within 3 days.";

let intervalHandle = null;
let jobRunning = false;

export const getPendingOrderExpiryCutoff = (now = new Date()) =>
    new Date(now.getTime() - PENDING_ORDER_EXPIRY_MS);

export const isExpiredPendingOrder = (order, now = new Date()) => {
    if (!order || order.orderStatus !== "pending" || !order.createdAt) return false;
    const createdAt = new Date(order.createdAt);
    return !Number.isNaN(createdAt.getTime()) &&
        createdAt.getTime() <= getPendingOrderExpiryCutoff(now).getTime();
};

const roundMoney = value =>
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;

async function cancelOneExpiredOrder(orderId, cutoff, now) {
    const session = await mongoose.startSession();
    let cancelledOrder = null;

    try {
        await session.withTransaction(async () => {
            // Re-check age and status inside the transaction so a concurrent
            // admin confirmation cannot be overwritten by this scheduled job.
            const order = await Order.findOne({
                _id: orderId,
                orderStatus: "pending",
                createdAt: { $lte: cutoff }
            }).session(session);

            if (!order) return;

            // Stock restoration and cancellation commit together exactly once.
            for (const item of order.items) {
                const restored = await Product.updateOne(
                    { _id: item.product },
                    { $inc: { stock: item.quantity } },
                    { session }
                );

                if (restored.matchedCount !== 1) {
                    throw new Error(`AUTO_CANCEL_STOCK_RESTORE_FAILED:${item.product}`);
                }
            }

            let refundStatus = "not_required";
            let refundAmount = 0;

            if (order.paymentStatus === "paid") {
                const payment = await PaymentTransaction.findOne({
                    order: order._id
                }).session(session);

                if (!payment || !["success", "partially_refunded"].includes(payment.status)) {
                    refundStatus = "requires_review";
                } else {
                    const merchantRefundId = `MIZ-AUTO-CANCEL-${order._id}`;
                    const existingRefund = payment.refunds.find(
                        refund => refund.merchantRefundId === merchantRefundId
                    );

                    if (existingRefund) {
                        refundAmount = existingRefund.amount;
                        refundStatus = existingRefund.status === "success"
                            ? "refunded"
                            : existingRefund.status === "failed"
                                ? "requires_review"
                                : "queued";
                    } else {
                        const refundableBalance = roundMoney(
                            Number(payment.amount || 0) - Number(payment.refundedAmount || 0)
                        );
                        const orderAmount = roundMoney(order.total);

                        if (orderAmount <= 0 || refundableBalance + 0.01 < orderAmount) {
                            refundStatus = "requires_review";
                        } else {
                            refundAmount = orderAmount;
                            payment.refunds.push({
                                refundId: "",
                                merchantRefundId,
                                amount: refundAmount,
                                status: "created",
                                reason: "Automatic cancellation: order was not accepted within 3 days.",
                                initiatedAt: now,
                                gatewayResponse: {
                                    queueType: "automatic_order_expiry",
                                    gatewayProcessing: "not_configured"
                                }
                            });
                            payment.markModified("refunds");
                            await payment.save({ session });
                            refundStatus = "queued";
                        }
                    }
                }
            } else if (order.paymentStatus === "refunded") {
                refundStatus = "refunded";
                refundAmount = roundMoney(order.total);
            }

            order.orderStatus = "cancelled";
            order.autoCancelledAt = now;
            order.autoCancellationReason = AUTO_CANCEL_REASON;
            order.refundStatus = refundStatus;
            order.refundAmount = refundAmount;
            order.cancellationEmailStatus = order.customer?.email ? "pending" : "not_required";
            order.cancellationEmailLastAttemptAt = null;
            order.statusHistory.push({
                status: "cancelled",
                note: refundStatus === "queued"
                    ? `${AUTO_CANCEL_REASON} A refund has been queued for gateway processing.`
                    : refundStatus === "requires_review"
                        ? `${AUTO_CANCEL_REASON} Payment requires manual refund review.`
                        : AUTO_CANCEL_REASON,
                changedAt: now
            });

            cancelledOrder = await order.save({ session });
        });

        return cancelledOrder;
    } finally {
        await session.endSession();
    }
}

async function sendCancellationNotice(order) {
    if (!order?.customer?.email) return;

    const attemptedAt = new Date();
    const retryBefore = new Date(attemptedAt.getTime() - EMAIL_RETRY_DELAY_MS);

    // Atomically claim the email attempt so multiple server instances do not
    // send duplicate cancellation notices. A stale "sending" claim is retryable.
    const claimedOrder = await Order.findOneAndUpdate(
        {
            _id: order._id,
            cancellationEmailStatus: { $in: ["pending", "failed", "sending"] },
            $or: [
                { cancellationEmailLastAttemptAt: null },
                { cancellationEmailLastAttemptAt: { $lte: retryBefore } }
            ]
        },
        {
            $set: {
                cancellationEmailStatus: "sending",
                cancellationEmailLastAttemptAt: attemptedAt
            }
        },
        { new: true }
    );

    if (!claimedOrder) return;

    try {
        await sendOrderCancellationEmail({
            to: claimedOrder.customer.email,
            name: claimedOrder.customer.name,
            orderNumber: claimedOrder.orderNumber,
            refundStatus: claimedOrder.refundStatus,
            refundAmount: claimedOrder.refundAmount
        });

        await Order.updateOne(
            { _id: claimedOrder._id, cancellationEmailStatus: "sending" },
            {
                $set: {
                    cancellationEmailStatus: "sent",
                    cancellationEmailSentAt: new Date()
                }
            }
        );
    } catch (error) {
        console.error(
            `[OrderExpiry] Cancellation email failed for ${claimedOrder.orderNumber}:`,
            error.message
        );
        await Order.updateOne(
            { _id: claimedOrder._id, cancellationEmailStatus: "sending" },
            { $set: { cancellationEmailStatus: "failed" } }
        );
    }
}

async function retryCancellationEmails(now = new Date()) {
    const retryBefore = new Date(now.getTime() - EMAIL_RETRY_DELAY_MS);
    const orders = await Order.find({
        orderStatus: "cancelled",
        autoCancelledAt: { $ne: null },
        cancellationEmailStatus: { $in: ["pending", "failed", "sending"] },
        "customer.email": { $exists: true, $ne: "" },
        $or: [
            { cancellationEmailLastAttemptAt: null },
            { cancellationEmailLastAttemptAt: { $lte: retryBefore } }
        ]
    })
        .sort({ autoCancelledAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

    for (const order of orders) {
        await sendCancellationNotice(order);
    }
}

export async function processExpiredPendingOrders(now = new Date()) {
    const cutoff = getPendingOrderExpiryCutoff(now);
    const expired = await Order.find({
        orderStatus: "pending",
        createdAt: { $lte: cutoff }
    })
        .select("_id orderNumber")
        .sort({ createdAt: 1 })
        .limit(BATCH_SIZE)
        .lean();

    let cancelledCount = 0;

    for (const candidate of expired) {
        try {
            const cancelledOrder = await cancelOneExpiredOrder(candidate._id, cutoff, now);

            if (cancelledOrder) {
                cancelledCount += 1;
                await sendCancellationNotice(cancelledOrder);
                console.log(
                    `[OrderExpiry] Cancelled ${cancelledOrder.orderNumber}; refund status: ${cancelledOrder.refundStatus}.`
                );
            }
        } catch (error) {
            console.error(
                `[OrderExpiry] Could not cancel ${candidate.orderNumber}:`,
                error.message
            );
        }
    }

    await retryCancellationEmails(now);
    return { checked: expired.length, cancelled: cancelledCount };
}

export function startPendingOrderExpiryJob() {
    if (intervalHandle) return intervalHandle;

    const run = async () => {
        if (jobRunning) return;
        jobRunning = true;

        try {
            const result = await processExpiredPendingOrders();
            if (result.cancelled > 0) {
                console.log(
                    `[OrderExpiry] Run complete: ${result.cancelled} order(s) auto-cancelled.`
                );
            }
        } catch (error) {
            console.error("[OrderExpiry] Scheduled run failed:", error.message);
        } finally {
            jobRunning = false;
        }
    };

    void run();
    intervalHandle = setInterval(run, PENDING_ORDER_EXPIRY_INTERVAL_MS);
    intervalHandle.unref?.();

    console.log("[OrderExpiry] Automatic pending-order cancellation enabled (72 hours).");
    return intervalHandle;
}
