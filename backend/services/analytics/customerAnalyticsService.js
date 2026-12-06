import mongoose from "mongoose";
import Order from "../../models/Order.js";
import PaymentTransaction from "../../models/PaymentTransaction.js";
import { resolveRange } from "./dateRangeService.js";

const round = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const eligibleMatch = { paymentStatus: "paid", orderStatus: { $ne: "cancelled" } };

// Extract digit matches and concatenate them to normalize phone numbers.
const normalizedPhoneExpression = input => ({
    $reduce: {
        input: { $regexFindAll: { input, regex: "[0-9]" } },
        initialValue: "",
        in: { $concat: ["$$value", "$$this.match"] }
    }
});

function refundLookup() {
    return [
        { $lookup: {
            from: PaymentTransaction.collection.name,
            let: { orderId: "$_id" },
            pipeline: [
                { $match: {
                    $expr: { $eq: ["$order", "$$orderId"] },
                    status: { $in: ["partially_refunded", "refunded"] }
                } },
                { $group: {
                    _id: null,
                    amount: { $sum: { $ifNull: ["$refundedAmount", 0] } }
                } }
            ],
            as: "refundRows"
        } },
        { $addFields: {
            refundAmount: { $ifNull: [{ $arrayElemAt: ["$refundRows.amount", 0] }, 0] },
            netTotal: { $max: [0, { $subtract: [{ $ifNull: ["$total", 0] }, { $ifNull: [{ $arrayElemAt: ["$refundRows.amount", 0] }, 0] }] }] },
            customerKey: {
                $switch: {
                    branches: [
                        { case: { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ["$customer.email", ""] } } } }, 0] }, then: { $concat: ["email:", { $toLower: { $trim: { input: "$customer.email" } } }] } },
                        { case: { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ["$customer.phone", ""] } } } }, 0] }, then: { $concat: ["phone:", normalizedPhoneExpression({ $trim: { input: "$customer.phone" } })] } },
                        { case: { $ne: ["$customerAccount", null] }, then: { $concat: ["account:", { $toString: "$customerAccount" }] } }
                    ],
                    default: null
                }
            }
        } }
    ];
}

export function buildCustomerGroupingPipeline(start, end) {
    return [
        { $match: { ...eligibleMatch } },
        ...refundLookup(),
        { $match: { customerKey: { $ne: null } } },
        { $group: {
            _id: "$customerKey",
            name: { $last: "$customer.name" },
            email: { $last: "$customer.email" },
            phone: { $last: "$customer.phone" },
            customerAccount: { $last: "$customerAccount" },
            firstOrderAt: { $min: "$createdAt" },
            lastOrderAt: { $max: "$createdAt" },
            lifetimeOrders: { $sum: 1 },
            lifetimeGross: { $sum: { $ifNull: ["$total", 0] } },
            lifetimeRefunds: { $sum: "$refundAmount" },
            lifetimeNet: { $sum: "$netTotal" },
            periodOrders: { $sum: { $cond: [{ $and: [{ $gte: ["$createdAt", start] }, { $lt: ["$createdAt", end] }] }, 1, 0] } },
            periodGross: { $sum: { $cond: [{ $and: [{ $gte: ["$createdAt", start] }, { $lt: ["$createdAt", end] }] }, { $ifNull: ["$total", 0] }, 0] } },
            periodRefunds: { $sum: { $cond: [{ $and: [{ $gte: ["$createdAt", start] }, { $lt: ["$createdAt", end] }] }, "$refundAmount", 0] } },
            periodNet: { $sum: { $cond: [{ $and: [{ $gte: ["$createdAt", start] }, { $lt: ["$createdAt", end] }] }, "$netTotal", 0] } }
        } },
        { $match: { periodOrders: { $gt: 0 } } },
        { $addFields: {
            isNewCustomer: { $and: [{ $gte: ["$firstOrderAt", start] }, { $lt: ["$firstOrderAt", end] }] },
            isReturningCustomer: { $lt: ["$firstOrderAt", start] },
            isRepeatCustomer: { $gt: ["$lifetimeOrders", 1] }
        } }
    ];
}

export async function getCustomerAnalytics(query = {}, now = new Date()) {
    const range = await resolveRange(query, now);
    const groups = await Order.aggregate(buildCustomerGroupingPipeline(range.start, range.end));
    const customers = groups.map(customer => ({
        customerKey: customer._id,
        name: customer.name || "Customer",
        email: customer.email || "",
        phone: customer.phone || "",
        customerAccount: customer.customerAccount ? String(customer.customerAccount) : null,
        firstOrderAt: customer.firstOrderAt,
        lastOrderAt: customer.lastOrderAt,
        ordersInPeriod: Number(customer.periodOrders) || 0,
        lifetimeOrders: Number(customer.lifetimeOrders) || 0,
        periodSpend: round(customer.periodNet),
        lifetimeSpend: round(customer.lifetimeNet),
        lifetimeRefunds: round(customer.lifetimeRefunds),
        customerType: range.period === "lifetime" ? (Number(customer.lifetimeOrders) > 1 ? "returning" : "new") : customer.isNewCustomer ? "new" : "returning",
        isRepeatCustomer: Boolean(customer.isRepeatCustomer)
    }));
    const totalCustomers = customers.length;
    const newCustomers = customers.filter(customer => customer.customerType === "new").length;
    const returningCustomers = totalCustomers - newCustomers;
    const repeatCustomers = customers.filter(customer => customer.isRepeatCustomer).length;
    const totalLifetimeSpend = customers.reduce((sum, customer) => sum + customer.lifetimeSpend, 0);
    const totalPeriodSpend = customers.reduce((sum, customer) => sum + customer.periodSpend, 0);
    const totalPeriodOrders = customers.reduce((sum, customer) => sum + customer.ordersInPeriod, 0);
    return {
        range: { period: range.period, from: range.from, to: range.to, days: range.days, timezone: range.timezone },
        summary: {
            totalCustomers,
            newCustomers,
            returningCustomers,
            repeatCustomers,
            repeatPurchaseRate: totalCustomers ? round(repeatCustomers / totalCustomers * 100) : null,
            averageLifetimeValue: totalCustomers ? round(totalLifetimeSpend / totalCustomers) : null,
            lifetimeRevenue: round(totalLifetimeSpend),
            periodRevenue: round(totalPeriodSpend),
            ordersInPeriod: totalPeriodOrders
        },
        topCustomers: [...customers].sort((a, b) => b.periodSpend - a.periodSpend || b.ordersInPeriod - a.ordersInPeriod).slice(0, 10),
        notes: {
            identity: "Customers are grouped by normalized email address. Phone number is used when email is missing; account ID is used when both are missing.",
            repeatPurchaseRate: "Customers with more than one successful, non-cancelled order over their recorded history, divided by customers who ordered in the selected period.",
            lifetimeValue: "Average recorded net spending across all eligible order history for customers who ordered in the selected period. This is historical value, not a prediction.",
            newCustomer: "A new customer is one whose first recorded successful, non-cancelled order falls inside the selected date range."
        }
    };
}

export async function getCustomerPurchaseHistory(customerKey) {
    if (typeof customerKey !== "string" || customerKey.length < 7 || customerKey.length > 320) {
        throw Object.assign(new Error("A valid customer reference is required."), { statusCode: 400 });
    }
    let identityMatch;
    if (customerKey.startsWith("email:")) {
        const email = customerKey.slice(6).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw Object.assign(new Error("Invalid customer reference."), { statusCode: 400 });
        }
        identityMatch = {
            $expr: {
                $eq: [
                    { $toLower: { $trim: { input: { $ifNull: ["$customer.email", ""] } } } },
                    email
                ]
            }
        };
    } else if (customerKey.startsWith("phone:")) {
        const phone = customerKey.slice(6).replace(/\D/g, "");
        if (phone.length < 7 || phone.length > 15) {
            throw Object.assign(new Error("Invalid customer reference."), { statusCode: 400 });
        }
        identityMatch = { $expr: { $eq: [
            normalizedPhoneExpression({ $ifNull: ["$customer.phone", ""] }),
            phone
        ] } };
    } else if (customerKey.startsWith("account:")) {
        const id = customerKey.slice(8);
        if (!/^[a-f\d]{24}$/i.test(id)) {
            throw Object.assign(new Error("Invalid customer reference."), { statusCode: 400 });
        }
        identityMatch = { customerAccount: new mongoose.Types.ObjectId(id) };
    } else {
        throw Object.assign(new Error("Invalid customer reference."), { statusCode: 400 });
    }
    const orders = await Order.aggregate([
        { $match: { ...eligibleMatch, ...identityMatch } },
        ...refundLookup(),
        { $sort: { createdAt: -1 } },
        { $project: {
            _id: 0,
            orderNumber: 1,
            date: "$createdAt",
            orderStatus: 1,
            total: 1,
            refundAmount: 1,
            netTotal: 1,
            items: { $map: {
                input: { $ifNull: ["$items", []] },
                as: "item",
                in: { name: "$$item.name", sku: "$$item.sku", quantity: "$$item.quantity", subtotal: "$$item.subtotal" }
            } }
        } }
    ]);
    return {
        orders: orders.map(order => ({
            ...order,
            total: round(order.total),
            refundAmount: round(order.refundAmount),
            netTotal: round(order.netTotal)
        })),
        summary: {
            orders: orders.length,
            grossSpend: round(orders.reduce((sum, order) => sum + order.total, 0)),
            refunds: round(orders.reduce((sum, order) => sum + order.refundAmount, 0)),
            netSpend: round(orders.reduce((sum, order) => sum + order.netTotal, 0))
        }
    };
}
