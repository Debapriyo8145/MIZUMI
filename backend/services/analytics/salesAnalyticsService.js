import Order from "../../models/Order.js";
import PaymentTransaction from "../../models/PaymentTransaction.js";
import Product from "../../models/Product.js";
import { addDays, resolveRange } from "./dateRangeService.js";

const round = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const percentChange = (current, previous) => previous > 0
    ? round(((current - previous) / previous) * 100)
    : null;

function itemStages() {
    return [
        { $unwind: "$items" },
        { $lookup: {
            from: Product.collection.name,
            localField: "items.product",
            foreignField: "_id",
            as: "productInfo"
        } },
        { $addFields: {
            itemSubtotal: { $ifNull: ["$items.subtotal", { $multiply: ["$items.price", "$items.quantity"] }] },
            category: { $ifNull: [{ $arrayElemAt: ["$productInfo.category", 0] }, "uncategorized"] }
        } },
        { $addFields: {
            itemRevenue: {
                $cond: [
                    { $gt: ["$itemsSubtotal", 0] },
                    { $max: [0, { $subtract: [
                        "$itemSubtotal",
                        { $multiply: [
                            { $ifNull: ["$discount", 0] },
                            { $divide: ["$itemSubtotal", "$itemsSubtotal"] }
                        ] }
                    ] }] },
                    0
                ]
            }
        } }
    ];
}

export function buildSalesPipeline(start, end) {
    const itemFacetStages = itemStages();
    return [
        { $match: { createdAt: { $gte: start, $lt: end } } },
        { $lookup: {
            from: PaymentTransaction.collection.name,
            let: { orderId: "$_id" },
            pipeline: [
                { $match: { $expr: { $eq: ["$order", "$$orderId"] }, status: { $in: ["partially_refunded", "refunded"] } } },
                { $group: { _id: null, amount: { $sum: { $ifNull: ["$refundedAmount", 0] } } } }
            ],
            as: "refundRows"
        } },
        { $addFields: {
            refundAmount: { $ifNull: [{ $arrayElemAt: ["$refundRows.amount", 0] }, 0] },
            eligible: { $and: [
                { $eq: ["$paymentStatus", "paid"] },
                { $ne: ["$orderStatus", "cancelled"] }
            ] },
            day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } },
            itemsSubtotal: { $sum: { $map: {
                input: { $ifNull: ["$items", []] },
                as: "item",
                in: { $ifNull: ["$$item.subtotal", { $multiply: ["$$item.price", "$$item.quantity"] }] }
            } } }
        } },
        { $addFields: {
            netSales: { $cond: ["$eligible", { $max: [0, { $subtract: [{ $ifNull: ["$total", 0] }, "$refundAmount"] }] }, 0] }
        } },
        { $facet: {
            summary: [
                { $group: { _id: null,
                    orders: { $sum: { $cond: ["$eligible", 1, 0] } },
                    grossSales: { $sum: { $cond: ["$eligible", { $ifNull: ["$total", 0] }, 0] } },
                    netSales: { $sum: "$netSales" },
                    refunds: { $sum: "$refundAmount" }
                } }
            ],
            daily: [
                { $group: { _id: "$day", orders: { $sum: { $cond: ["$eligible", 1, 0] } }, sales: { $sum: "$netSales" } } },
                { $sort: { _id: 1 } },
                { $project: { _id: 0, date: "$_id", orders: 1, sales: 1 } }
            ],
            categories: [
                { $match: { eligible: true } },
                ...itemFacetStages,
                { $group: { _id: "$category", revenue: { $sum: "$itemRevenue" }, units: { $sum: "$items.quantity" }, productIds: { $addToSet: "$items.product" } } },
                { $project: { _id: 0, category: "$_id", revenue: 1, units: 1, productCount: { $size: "$productIds" } } },
                { $sort: { revenue: -1, category: 1 } }
            ],
            products: [
                { $match: { eligible: true } },
                ...itemFacetStages,
                { $group: { _id: "$items.product", name: { $first: "$items.name" }, sku: { $first: "$items.sku" }, category: { $first: "$category" }, quantity: { $sum: "$items.quantity" }, revenue: { $sum: "$itemRevenue" } } },
                { $project: { _id: 0, productId: { $toString: "$_id" }, name: 1, sku: 1, category: 1, quantity: 1, revenue: 1 } },
                { $sort: { quantity: -1, revenue: -1, name: 1 } }
            ]
        } }
    ];
}

async function aggregateSales(start, end, includeListedProducts = false) {
    const [result, listedProducts] = await Promise.all([
        Order.aggregate(buildSalesPipeline(start, end)).then(rows => rows[0]),
        includeListedProducts
            ? Product.find({ isActive: true }).select("name sku category").lean()
            : Promise.resolve([])
    ]);
    const summary = result?.summary?.[0] || {};
    const soldProducts = (result?.products || []).map(product => ({
        ...product,
        revenue: round(product.revenue),
        quantity: Number(product.quantity) || 0
    }));
    const soldById = new Map(soldProducts.map(product => [product.productId, product]));
    const products = includeListedProducts
        ? listedProducts.map(product => {
            const productId = String(product._id);
            const sales = soldById.get(productId);
            return {
                productId,
                name: product.name,
                sku: product.sku,
                category: product.category || "uncategorized",
                quantity: sales?.quantity || 0,
                revenue: sales?.revenue || 0
            };
        })
        : soldProducts;
    const categories = (result?.categories || []).map(category => ({
        ...category,
        revenue: round(category.revenue),
        units: Number(category.units) || 0
    }));
    return {
        orders: summary.orders || 0,
        grossSales: round(summary.grossSales || 0),
        netSales: round(summary.netSales || 0),
        refunds: round(summary.refunds || 0),
        averageOrderValue: summary.orders ? round(summary.grossSales / summary.orders) : null,
        daily: result?.daily || [],
        categories,
        products,
        unitsSold: soldProducts.reduce((sum, product) => sum + product.quantity, 0),
        productCount: soldProducts.length,
        productSales: round(categories.reduce((sum, category) => sum + category.revenue, 0))
    };
}

export async function getSalesAnalytics(query = {}, now = new Date()) {
    const range = await resolveRange(query, now);
    const [current, previous] = await Promise.all([
        aggregateSales(range.start, range.end, true),
        range.period === "lifetime" ? Promise.resolve({ netSales: 0, orders: 0, unitsSold: 0, averageOrderValue: null }) : aggregateSales(range.prevStart, range.prevEnd)
    ]);
    const dailyMap = new Map(current.daily.map(item => [item.date, item]));
    return {
        range: { period: range.period, from: range.from, to: range.to, days: range.days, timezone: range.timezone },
        summary: {
            netSales: current.netSales,
            productSales: current.productSales,
            orders: current.orders,
            unitsSold: current.unitsSold,
            productsSold: current.productCount,
            averageOrderValue: current.averageOrderValue,
            refunds: current.refunds
        },
        comparison: {
            netSales: { current: current.netSales, previous: previous.netSales, changePercent: percentChange(current.netSales, previous.netSales) },
            orders: { current: current.orders, previous: previous.orders, changePercent: percentChange(current.orders, previous.orders) },
            unitsSold: { current: current.unitsSold, previous: previous.unitsSold, changePercent: percentChange(current.unitsSold, previous.unitsSold) },
            averageOrderValue: { current: current.averageOrderValue, previous: previous.averageOrderValue, changePercent: current.averageOrderValue === null || previous.averageOrderValue === null ? null : percentChange(current.averageOrderValue, previous.averageOrderValue) }
        },
        trend: range.period === "lifetime"
            ? Array.from(current.daily.reduce((months, item) => {
                const month = item.date.slice(0, 7) + "-01";
                const row = months.get(month) || { date: month, orders: 0, sales: 0 };
                row.orders += Number(item.orders) || 0;
                row.sales += Number(item.sales) || 0;
                months.set(month, row);
                return months;
            }, new Map()).values()).map(item => ({ ...item, sales: round(item.sales) }))
            : Array.from({ length: range.days }, (_, index) => {
                const date = addDays(range.from, index);
                const item = dailyMap.get(date);
                return { date, orders: item?.orders || 0, sales: round(item?.sales || 0) };
            }),
        categories: current.categories,
        listedProductCount: current.products.length,
        bestSellingProducts: [...current.products]
            .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue || a.name.localeCompare(b.name))
            .slice(0, 20),
        slowestSellingProducts: [...current.products]
            .sort((a, b) => a.quantity - b.quantity || a.revenue - b.revenue || a.name.localeCompare(b.name))
            .slice(0, 10),
        notes: {
            categoryRevenue: "Product sales are after order discounts but before refunds. Refunds are not linked to individual products in the current order records.",
            productQuantity: "Counts units in paid orders. Refunded item quantities are not stored separately.",
            categorySource: "Uses each product's current category, because category is not saved as a snapshot on order items."
        }
    };
}
