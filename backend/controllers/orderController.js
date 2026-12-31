
import mongoose from "mongoose";
import Order from "../models/Order.js";
import { syncCustomerRecognition } from "../services/customerRecognitionService.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import Razorpay from "razorpay";
import Product from "../models/Product.js";
import ShippingSettings from "../models/ShippingSettings.js";
import StoreSettings from "../models/StoreSettings.js";
import { getMinimumPurchaseStatus } from "../utils/minimumPurchase.js";
import { calculateCheckoutShippingQuote } from "./shippingQuoteController.js";

/* =====================================================
   ORDER CONTROLLER
   ===================================================== */

const VALID_STATUSES = [
    "pending",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled"
];

const STATUS_TRANSITIONS = {
    pending: ["processing", "cancelled"],
    // Retain a path for orders created before the simplified workflow.
    confirmed: ["processing", "shipped", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: []
};

const MAX_ORDER_ITEMS = 30;
const MAX_ITEM_QUANTITY = 100;
const CURRENT_POLICY_VERSION = "2026-11-18";

/* =====================================================
   HELPERS
   ===================================================== */

function sendError(res, status, message) {
    return res.status(status).json({
        success: false,
        message
    });
}

function cleanString(value) {
    return typeof value === "string" ? value.trim() : "";
}

function resolveOrderItemShippingType(item) {
    const category = String(item.product?.category || "").toLowerCase();
    const aquaticCategory = ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "other-invertebrates", "plants", "oscars"].includes(category);
    const productType = item.product?.shipping?.shippingType;
    const snapshotType = item.shippingType;

    if (snapshotType && snapshotType !== "standard") return snapshotType;
    if (productType && productType !== "standard") return productType;
    if (aquaticCategory) return "live_aquatic";
    return snapshotType || productType || "standard";
}



function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInteger(value, fallback, maximum) {
    const parsed = Number.parseInt(value, 10);

    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        return fallback;
    }

    return Math.min(parsed, maximum);
}

function roundMoney(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validPhone(phone) {
    return /^[+]?[0-9\s()-]{7,20}$/.test(phone);
}

function validPostalCode(code) {
    return /^[a-zA-Z0-9\s-]{3,12}$/.test(code);
}

/* =====================================================
   1. CREATE ORDER
   Guest and authenticated customer checkout
   ===================================================== */

export const createOrder = async (req, res) => {
    let session;

    try {
        const {
            customer,
            shippingAddress,
            items,
            paymentMethod,
            customerNote,
            policyAcceptance
        } = req.body || {};

        /* POLICY ACCEPTANCE VALIDATION */

        if (
            policyAcceptance?.accepted !== true ||
            policyAcceptance?.version !== CURRENT_POLICY_VERSION
        ) {
            return sendError(
                res,
                400,
                "Please accept the current Terms & Conditions, Privacy Policy, and Return & Refund Policy before placing your order."
            );
        }

        const acceptedPolicy = {
            accepted: true,
            version: CURRENT_POLICY_VERSION,
            acceptedAt: new Date()
        };

        /* CUSTOMER VALIDATION */

        const customerName = cleanString(customer?.name);
        const customerPhone = cleanString(customer?.phone);
        const customerEmail = cleanString(customer?.email);

        if (!customerName || !customerPhone) {
            return sendError(
                res,
                400,
                "Customer name and phone number are required."
            );
        }

        if (customerName.length > 100) {
            return sendError(res, 400, "Customer name is too long.");
        }

        if (!validPhone(customerPhone)) {
            return sendError(res, 400, "Invalid phone number.");
        }

        if (customerEmail) {
            if (
                customerEmail.length > 254 ||
                !validEmail(customerEmail)
            ) {
                return sendError(res, 400, "Invalid email address.");
            }
        }

        /* ADDRESS VALIDATION */

        const addressLine1 = cleanString(shippingAddress?.addressLine1);
        const addressLine2 = cleanString(shippingAddress?.addressLine2);
        const city = cleanString(shippingAddress?.city);
        const state = cleanString(shippingAddress?.state);
        const postalCode = cleanString(shippingAddress?.postalCode);
        const country = cleanString(shippingAddress?.country) || "India";

        if (!addressLine1 || !city || !state || !postalCode) {
            return sendError(
                res,
                400,
                "Complete shipping address is required."
            );
        }

        if (
            addressLine1.length > 200 ||
            addressLine2.length > 200 ||
            city.length > 100 ||
            state.length > 100 ||
            country.length > 100
        ) {
            return sendError(
                res,
                400,
                "One or more address fields are too long."
            );
        }

        if (!validPostalCode(postalCode)) {
            return sendError(res, 400, "Invalid postal code.");
        }

        /* ORDER ITEMS VALIDATION */

        if (!Array.isArray(items) || items.length === 0) {
            return sendError(
                res,
                400,
                "Your order must contain at least one product."
            );
        }

        if (items.length > MAX_ORDER_ITEMS) {
            return sendError(
                res,
                400,
                "Too many different products in one order."
            );
        }

        /*
          Enforce the minimum against authoritative product prices.
          Shipping, handling and client-submitted prices are deliberately
          excluded. Duplicate product IDs are combined before calculation.
        */
        const minimumQuantities = new Map();

        for (const item of items) {
            const productId = String(item?.productId || "");
            const quantity = Number(item?.quantity);

            if (!mongoose.isValidObjectId(productId)) {
                return sendError(res, 400, "An order contains an invalid product.");
            }

            if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
                return sendError(res, 400, "Product quantity must be between 1 and 100.");
            }

            const combinedQuantity = (minimumQuantities.get(productId) || 0) + quantity;
            if (combinedQuantity > MAX_ITEM_QUANTITY) {
                return sendError(res, 400, "Maximum quantity per product is 100.");
            }
            minimumQuantities.set(productId, combinedQuantity);
        }

        const minimumProducts = await Product.find({
            _id: { $in: [...minimumQuantities.keys()] },
            isActive: true
        }).select("_id name price").lean();

        if (minimumProducts.length !== minimumQuantities.size) {
            return sendError(res, 400, "One or more products are no longer available.");
        }

        let eligibleSubtotal = 0;
        for (const product of minimumProducts) {
            const price = Number(product.price);
            if (!Number.isFinite(price) || price < 0) {
                return sendError(res, 400, "A product has an invalid price. Please contact the store.");
            }
            eligibleSubtotal = roundMoney(
                eligibleSubtotal + roundMoney(price * minimumQuantities.get(String(product._id)))
            );
        }

        const storeSettings = await StoreSettings.findById("store-settings").select("minimumPurchaseAmount").lean();
        const minimumPurchaseAmount = Number(storeSettings?.minimumPurchaseAmount ?? 0);
        const minimumPurchaseStatus = getMinimumPurchaseStatus(eligibleSubtotal, minimumPurchaseAmount);

        if (!minimumPurchaseStatus.eligible) {
            return res.status(400).json({
                success: false,
                code: "MINIMUM_PURCHASE_NOT_MET",
                message: `Your product subtotal must be at least ₹${minimumPurchaseStatus.minimumPurchaseAmount.toFixed(2)}. Add ₹${minimumPurchaseStatus.remainingAmount.toFixed(2)} more to continue.`,
                minimumPurchaseAmount: minimumPurchaseStatus.minimumPurchaseAmount,
                subtotal: minimumPurchaseStatus.subtotal,
                remainingAmount: minimumPurchaseStatus.remainingAmount
            });
        }

        if (paymentMethod !== "razorpay") {
            return sendError(res, 400, "MIZUMI accepts prepaid Razorpay payments only.");
        }
        const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim();
        const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
        if (!razorpayKeyId || !razorpayKeySecret) {
            return sendError(res, 503, "Secure online payment is temporarily unavailable. Your order has not been created.");
        }

        /* CUSTOMER NOTE VALIDATION */

        const note = cleanString(customerNote);

        if (note.length > 1000) {
            return sendError(
                res,
                400,
                "Order note must be 1000 characters or fewer."
            );
        }

        /*
          Combine duplicate product IDs.
          This prevents duplicate stock deductions.
        */

        const quantities = new Map();

        for (const item of items) {
            const productId = String(item?.productId || "");
            const quantity = Number(item?.quantity);

            if (!mongoose.isValidObjectId(productId)) {
                return sendError(
                    res,
                    400,
                    "An order contains an invalid product."
                );
            }

            if (
                !Number.isSafeInteger(quantity) ||
                quantity < 1 ||
                quantity > MAX_ITEM_QUANTITY
            ) {
                return sendError(
                    res,
                    400,
                    "Product quantity must be between 1 and 100."
                );
            }

            const currentQuantity = quantities.get(productId) || 0;
            const newQuantity = currentQuantity + quantity;

            if (newQuantity > MAX_ITEM_QUANTITY) {
                return sendError(
                    res,
                    400,
                    "Maximum quantity per product is 100."
                );
            }

            quantities.set(productId, newQuantity);
        }

        /* SERVER-CALCULATED SHIPPING QUOTE */
        let shippingQuote;
        try {
            shippingQuote = await calculateCheckoutShippingQuote({
                postalCode,
                items: [...quantities.entries()].map(([productId, quantity]) => ({ productId, quantity }))
            });
        } catch (shippingError) {
            return sendError(res, shippingError.statusCode || 422, shippingError.message || "Shipping is unavailable for this address.");
        }

        const clientShippingQuoteTotal = Number(req.body?.shippingQuoteTotal);
        if (!Number.isFinite(clientShippingQuoteTotal) ||
            Math.abs(clientShippingQuoteTotal - Number(shippingQuote.total)) > 0.01) {
            return res.status(409).json({
                success: false,
                code: "SHIPPING_QUOTE_CHANGED",
                message: "The shipping estimate has changed. Review the updated delivery method and total before placing the order.",
                shippingQuote
            });
        }

        /* DATABASE TRANSACTION */

        session = await mongoose.startSession();

        let createdOrder;

        await session.withTransaction(async () => {
            const orderItems = [];
            let subtotal = 0;

            for (const [productId, quantity] of quantities) {
                const product = await Product.findOne({
                    _id: productId,
                    isActive: true
                }).session(session);

                if (!product) {
                    throw new Error("PRODUCT_NOT_AVAILABLE");
                }

                if (
                    !Number.isFinite(product.price) ||
                    product.price < 0
                ) {
                    throw new Error("INVALID_PRODUCT_PRICE");
                }

                /*
                  Atomically decrease stock only when enough stock
                  is available. This protects against overselling.
                */

                const stockUpdate = await Product.updateOne(
                    {
                        _id: productId,
                        isActive: true,
                        stock: { $gte: quantity }
                    },
                    {
                        $inc: { stock: -quantity }
                    },
                    { session }
                );

                if (stockUpdate.modifiedCount !== 1) {
                    throw new Error("INSUFFICIENT_STOCK");
                }

                /*
                  Product price and details are taken from MongoDB,
                  never from customer-submitted data.
                */

                const itemSubtotal = roundMoney(
                    product.price * quantity
                );

                subtotal = roundMoney(subtotal + itemSubtotal);

                orderItems.push({
                    product: product._id,
                    sku: product.sku,
                    name: product.name,
                    image: product.image || "",
                    price: product.price,
                    quantity,
                    subtotal: itemSubtotal,
                    costSnapshot: (() => {
                        const productCostPerUnit = roundMoney(Number(product.pricing?.productCost || 0));
                        const packagingCostPerUnit = roundMoney(Number(product.pricing?.packagingCost || 0));
                        const otherCostPerUnit = roundMoney(Number(product.pricing?.website?.otherCosts || 0));
                        const totalUnitCost = roundMoney(
                            productCostPerUnit + packagingCostPerUnit + otherCostPerUnit
                        );

                        return {
                            productCostPerUnit,
                            packagingCostPerUnit,
                            otherCostPerUnit,
                            totalUnitCost,
                            totalLineCost: roundMoney(totalUnitCost * quantity),
                            capturedAt: new Date()
                        };
                    })(),
                    shippingType: (() => {
                        const category = String(product.category || "").toLowerCase();
                        const aquaticCategory = ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "other-invertebrates", "plants", "oscars"].includes(category);
                        const configuredType = product.shipping?.shippingType;
                        return aquaticCategory && (!configuredType || configuredType === "standard")
                            ? "live_aquatic"
                            : configuredType || "standard";
                    })(),
                    packageWeightKg: product.shipping?.packageWeightKg ?? null,
                    packageLengthCm: product.shipping?.packageLengthCm ?? null,
                    packageWidthCm: product.shipping?.packageWidthCm ?? null,
                    packageHeightCm: product.shipping?.packageHeightCm ?? null,
                    packagingProfileId: product.shipping?.packagingProfileId || "",
                    requiresAirOnly: product.shipping?.requiresAirOnly === true
                });
            }

            // Re-check inside the transaction against the exact subtotal
            // used to create the order, closing price/settings race windows.
            const currentStoreSettings = await StoreSettings.findById("store-settings")
                .select("minimumPurchaseAmount")
                .session(session)
                .lean();
            const currentMinimum = Number(currentStoreSettings?.minimumPurchaseAmount ?? 0);
            const currentMinimumStatus = getMinimumPurchaseStatus(subtotal, currentMinimum);

            if (!currentMinimumStatus.eligible) {
                const minimumError = new Error("MINIMUM_PURCHASE_NOT_MET");
                minimumError.minimumPurchaseStatus = currentMinimumStatus;
                throw minimumError;
            }

            if (Math.abs(Number(shippingQuote.subtotal) - subtotal) > 0.01) {
                throw new Error("ORDER_PRICE_CHANGED");
            }

            const shippingFee = roundMoney(Number(shippingQuote.shippingFee) || 0);
            const discount = 0;
            const shippingPackages = (shippingQuote.packages || []).map((item, index) => {
                const dimensions = item.packagingDimensionsCm || {};
                return {
                    packageId: "PKG-" + String(index + 1).padStart(2, "0"),
                    profileId: item.profileId || "",
                    profileName: item.packagingProfile || "",
                    carrierServiceId: item.serviceId || item.deliveryMethod || "configured",
                    carrierName: item.carrierName || "MIZUMI configured delivery",
                    serviceName: item.serviceName || item.deliveryLabel || "Configured service",
                    packageType: item.packageType === "live_aquatic" ? "live_aquatic" : "standard",
                    zoneCode: item.zoneCode || "CONFIGURED",
                    deliveryMethod: item.deliveryMethod || "legacy",
                    deliveryLabel: item.deliveryLabel || "",
                    productNames: item.productNames || [],
                    lengthCm: Number(dimensions.length ?? item.lengthCm ?? 0),
                    widthCm: Number(dimensions.width ?? item.widthCm ?? 0),
                    heightCm: Number(dimensions.height ?? item.heightCm ?? 0),
                    actualWeightKg: Number(item.actualWeightKg || 0),
                    volumetricWeightKg: Number(item.volumetricWeightKg || 0),
                    rawChargeableWeightKg: Number(item.chargeableWeightKg ?? item.billableWeightKg ?? 0),
                    billableWeightKg: Number(item.billableWeightKg || 0),
                    courierCharge: Number(item.baseFreight ?? item.courierCharge ?? 0),
                    packagingMaterialCost: Number(item.packagingFee ?? item.packagingMaterialCost ?? 0),
                    terminalHandlingFee: Number(item.terminalHandlingFee || 0),
                    lastMileD2dFee: Number(item.lastMileD2dFee || 0),
                    remotePincodeSurcharge: Number(item.remotePincodeSurcharge || 0),
                    fuelSurcharge: Number(item.fuelSurcharge || 0),
                    shippingFee: Number(item.shippingFee || 0)
                };
            });
            const shippingBreakdown = shippingPackages.reduce((total, item) => ({
                courierCost: roundMoney(total.courierCost + item.courierCharge),
                packagingMaterialCost: roundMoney(total.packagingMaterialCost + item.packagingMaterialCost),
                terminalHandlingFee: roundMoney(total.terminalHandlingFee + item.terminalHandlingFee),
                lastMileD2dFee: roundMoney(total.lastMileD2dFee + item.lastMileD2dFee),
                remotePincodeSurcharge: roundMoney(total.remotePincodeSurcharge + item.remotePincodeSurcharge),
                fuelSurcharge: roundMoney(total.fuelSurcharge + item.fuelSurcharge)
            }), { courierCost: 0, packagingMaterialCost: 0, terminalHandlingFee: 0, lastMileD2dFee: 0, remotePincodeSurcharge: 0, fuelSurcharge: 0 });

            const total = roundMoney(
                subtotal + shippingFee - discount
            );
            if (total < 1) throw new Error("INVALID_RAZORPAY_AMOUNT");

            const newOrder = await Order.create(
                [
                    {
                        // Link order to the authenticated customer.
                        // Guest orders remain unlinked.
                        customerAccount: req.customer?._id || null,

                        customer: {
                            name: customerName,
                            email: customerEmail,
                            phone: customerPhone
                        },

                        shippingAddress: {
                            addressLine1,
                            addressLine2,
                            city,
                            state,
                            postalCode,
                            country
                        },

                        items: orderItems,

                        subtotal,
                        shippingFee,
                        shippingStatus: shippingPackages.length ? "quoted" : "pending",
                        shippingPackages,
                        shippingDeliveryMethod: shippingQuote.deliveryMethod || "none",
                        shippingDeliveryLabel: shippingQuote.deliveryLabel || "",
                        shippingBreakdown: { ...shippingBreakdown, quotedAt: new Date() },
                        discount,
                        total,

                        paymentMethod: "razorpay",
                        paymentStatus: "pending",

                        customerNote: note,

                        policyAcceptance: acceptedPolicy,

                        orderStatus: "pending",

                        statusHistory: [
                            {
                                status: "pending",
                                note: "Order placed."
                            }
                        ]
                    }
                ],
                { session }
            );

            createdOrder = newOrder[0];
        });

        const amountPaise = Math.round(Number(createdOrder.total) * 100);
        if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) throw new Error("INVALID_RAZORPAY_AMOUNT");
        let providerOrder;
        try {
            const razorpay = new Razorpay({ key_id: razorpayKeyId, key_secret: razorpayKeySecret });
            providerOrder = await razorpay.orders.create({
                amount: amountPaise, currency: "INR",
                receipt: createdOrder.orderNumber.slice(0, 40),
                notes: { mizumi_order_id: String(createdOrder._id), mizumi_order_number: createdOrder.orderNumber }
            });
            await PaymentTransaction.create({
                order: createdOrder._id, orderNumber: createdOrder.orderNumber,
                gateway: "razorpay",
                environment: process.env.RAZORPAY_ENVIRONMENT === "live" ? "production" : "sandbox",
                merchantOrderId: createdOrder.orderNumber, providerOrderId: providerOrder.id,
                amount: Number(createdOrder.total), amountPaise, currency: "INR", status: "created",
                metadata: { providerOrderStatus: providerOrder.status }
            });
        } catch (gatewayError) {
            const compensationSession = await mongoose.startSession();
            try {
                await compensationSession.withTransaction(async () => {
                    const unpaidOrder = await Order.findOne({
                        _id: createdOrder._id, paymentStatus: "pending", orderStatus: "pending"
                    }).session(compensationSession);
                    if (!unpaidOrder) return;
                    for (const item of unpaidOrder.items) {
                        const restored = await Product.updateOne(
                            { _id: item.product }, { $inc: { stock: item.quantity } },
                            { session: compensationSession }
                        );
                        if (restored.matchedCount !== 1) throw new Error("RAZORPAY_STOCK_COMPENSATION_FAILED");
                    }
                    unpaidOrder.orderStatus = "cancelled";
                    unpaidOrder.statusHistory.push({
                        status: "cancelled",
                        note: "Payment setup failed before checkout opened; reserved stock was released."
                    });
                    await unpaidOrder.save({ session: compensationSession });
                });
            } finally { await compensationSession.endSession(); }
            throw gatewayError;
        }
        return res.status(201).json({
            success: true, message: "Secure payment order created.", order: createdOrder,
            payment: { gateway: "razorpay", keyId: razorpayKeyId, providerOrderId: providerOrder.id, amount: amountPaise, currency: "INR" }
        });

    } catch (error) {
        if (error.message === "MINIMUM_PURCHASE_NOT_MET") {
            const status = error.minimumPurchaseStatus;
            return res.status(400).json({
                success: false,
                code: "MINIMUM_PURCHASE_NOT_MET",
                message: `Your product subtotal must be at least ₹${status.minimumPurchaseAmount.toFixed(2)}. Add ₹${status.remainingAmount.toFixed(2)} more to continue.`,
                minimumPurchaseAmount: status.minimumPurchaseAmount,
                subtotal: status.subtotal,
                remainingAmount: status.remainingAmount
            });
        }

        if (error.message === "PRODUCT_NOT_AVAILABLE") {
            return sendError(
                res,
                400,
                "One or more products are no longer available."
            );
        }

        if (error.message === "INSUFFICIENT_STOCK") {
            return sendError(
                res,
                409,
                "Insufficient stock for one or more products."
            );
        }

        if (error.message === "INVALID_RAZORPAY_AMOUNT") {
            return sendError(res, 400, "The order total must be at least ₹1.00 to use online payment.");
        }

        if (error.message === "INVALID_PRODUCT_PRICE") {
            return sendError(
                res,
                400,
                "A product has an invalid price. Please contact the store."
            );
        }

        console.error("Create order error:", error);

        return sendError(
            res,
            500,
            "Unable to place your order. Please try again."
        );

    } finally {
        if (session) {
            await session.endSession();
        }
    }
};


/* =====================================================
   2. GET CUSTOMER ORDER HISTORY
   Authenticated customer only
   ===================================================== */

export const getMyOrders = async (req, res) => {
    try {
        const page = parsePositiveInteger(
            req.query.page,
            1,
            Number.MAX_SAFE_INTEGER
        );

        const limit = parsePositiveInteger(
            req.query.limit,
            10,
            25
        );

        const skip = (page - 1) * limit;

        // Never retrieve orders using email or phone.
        // Only the authenticated account ID is used.
        const filter = {
            customerAccount: req.customer._id
        };

        /* OPTIONAL STATUS FILTER */

        if (req.query.status) {
            if (!VALID_STATUSES.includes(req.query.status)) {
                return sendError(
                    res,
                    400,
                    "Invalid order status."
                );
            }

            filter.orderStatus = req.query.status;
        }

        const [orders, totalOrders] = await Promise.all([
            Order.find(filter)
                .select("-__v")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Order.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            orders,
            totalOrders,
            currentPage: page,
            totalPages: Math.ceil(totalOrders / limit),
            pageSize: limit
        });

    } catch (error) {
        console.error("Customer order history error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve your orders."
        );
    }
};


/* =====================================================
   3. GET SINGLE CUSTOMER ORDER
   Authenticated customer only
   ===================================================== */

export const getMyOrderById = async (req, res) => {
    try {
        const identifier = cleanString(req.params.id);

        if (!identifier || identifier.length > 100) {
            return sendError(
                res,
                400,
                "Invalid order identifier."
            );
        }

        // Ownership is always checked against the logged-in account.
        const ownershipFilter = {
            customerAccount: req.customer._id
        };

        let order;

        if (mongoose.isValidObjectId(identifier)) {
            order = await Order.findOne({
                ...ownershipFilter,
                _id: identifier
            })
                .select("-__v")
                .lean();

        } else {
            order = await Order.findOne({
                ...ownershipFilter,
                orderNumber: identifier
            })
                .select("-__v")
                .lean();
        }

        if (!order) {
            return sendError(
                res,
                404,
                "Order not found."
            );
        }

        return res.status(200).json({
            success: true,
            order
        });

    } catch (error) {
        console.error("Customer order detail error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve order details."
        );
    }
};


/* =====================================================
   4. GET ALL ORDERS
   Admin only
   ===================================================== */

export const getOrders = async (req, res) => {
    try {
        const page = parsePositiveInteger(
            req.query.page,
            1,
            Number.MAX_SAFE_INTEGER
        );

        const limit = parsePositiveInteger(
            req.query.limit,
            10,
            50
        );

        const skip = (page - 1) * limit;

        const filter = {};

        /* STATUS FILTER */

        if (req.query.status) {
            if (!VALID_STATUSES.includes(req.query.status)) {
                return sendError(res, 400, "Invalid order status.");
            }

            // The Ready to Ship queue also includes orders created under
            // the previous Confirmed -> Processing workflow.
            filter.orderStatus = req.query.status === "processing"
                ? { $in: ["processing", "confirmed"] }
                : req.query.status;
        }

        /* SEARCH FILTER */

        if (req.query.search) {
            const searchText = cleanString(req.query.search);

            if (searchText.length > 100) {
                return sendError(
                    res,
                    400,
                    "Search text is too long."
                );
            }

            if (searchText) {
                const search = escapeRegex(searchText);

                filter.$or = [
                    {
                        orderNumber: {
                            $regex: search,
                            $options: "i"
                        }
                    },
                    {
                        "customer.name": {
                            $regex: search,
                            $options: "i"
                        }
                    },
                    {
                        "customer.email": {
                            $regex: search,
                            $options: "i"
                        }
                    },
                    {
                        "customer.phone": {
                            $regex: search,
                            $options: "i"
                        }
                    }
                ];
            }
        }

        /* DATE FILTER */

        if (req.query.startDate || req.query.endDate) {
            filter.createdAt = {};

            if (req.query.startDate) {
                const startDate = new Date(req.query.startDate);

                if (Number.isNaN(startDate.getTime())) {
                    return sendError(
                        res,
                        400,
                        "Invalid start date."
                    );
                }

                filter.createdAt.$gte = startDate;
            }

            if (req.query.endDate) {
                const endDate = new Date(req.query.endDate);

                if (Number.isNaN(endDate.getTime())) {
                    return sendError(
                        res,
                        400,
                        "Invalid end date."
                    );
                }

                endDate.setUTCHours(23, 59, 59, 999);

                filter.createdAt.$lte = endDate;
            }

            if (
                filter.createdAt.$gte &&
                filter.createdAt.$lte &&
                filter.createdAt.$gte > filter.createdAt.$lte
            ) {
                return sendError(
                    res,
                    400,
                    "Start date cannot be after end date."
                );
            }
        }

        const [orders, totalOrders] = await Promise.all([
            Order.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Order.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            totalOrders,
            currentPage: page,
            totalPages: Math.ceil(totalOrders / limit),
            pageSize: limit,
            orders
        });

    } catch (error) {
        console.error("Get orders error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve orders."
        );
    }
};


/* =====================================================
   5. GET SINGLE ORDER
   Admin only
   ===================================================== */

export const getOrderById = async (req, res) => {
    try {
        const identifier = req.params.id;

        let order;

        if (mongoose.isValidObjectId(identifier)) {
            order = await Order.findById(identifier)
                .populate("items.product", "category shipping")
                .lean();
        } else {
            order = await Order.findOne({ orderNumber: identifier })
                .populate("items.product", "category shipping")
                .lean();
        }

        if (!order) {
            return sendError(res, 404, "Order not found.");
        }

        order.items = (order.items || []).map(item => {
            const product = item.product && typeof item.product === "object" ? item.product : null;
            const normalized = { ...item, product: product?._id || item.product };
            normalized.shippingType = resolveOrderItemShippingType({ ...normalized, product });
            normalized.packageWeightKg = normalized.packageWeightKg ?? product?.shipping?.packageWeightKg ?? null;
            normalized.packageLengthCm = normalized.packageLengthCm ?? product?.shipping?.packageLengthCm ?? null;
            normalized.packageWidthCm = normalized.packageWidthCm ?? product?.shipping?.packageWidthCm ?? null;
            normalized.packageHeightCm = normalized.packageHeightCm ?? product?.shipping?.packageHeightCm ?? null;
            normalized.packagingProfileId = normalized.packagingProfileId || product?.shipping?.packagingProfileId || "";
            return normalized;
        });

        return res.status(200).json({
            success: true,
            order
        });

    } catch (error) {
        console.error("Get order details error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve order details."
        );
    }
};


/* =====================================================
   MANUAL SHIPPING LABEL
   Admin only. This stores courier/AWB details; it does not dispatch.
   ===================================================== */

export const saveOrderShippingLabel = async (req, res) => {
    try {
        const identifier = String(req.params.id || "");
        const order = mongoose.isValidObjectId(identifier)
            ? await Order.findById(identifier)
            : await Order.findOne({ orderNumber: identifier });

        if (!order) return sendError(res, 404, "Order not found.");
        if (order.paymentStatus !== "paid") {
            return sendError(res, 409, "A shipping label can only be generated for a paid order.");
        }
        if (order.orderStatus === "cancelled") {
            return sendError(res, 409, "A cancelled order cannot receive a shipping label.");
        }
        if (["shipped", "delivered"].includes(order.orderStatus)) {
            return sendError(res, 409, "This order has already been dispatched. Use the saved label to reprint it.");
        }
        if (!order.items.some(item => item.shippingType !== "service")) {
            return sendError(res, 400, "This order does not contain physical items that require a shipping label.");
        }

        const carrierName = cleanString(req.body?.carrierName);
        const trackingNumber = cleanString(req.body?.trackingNumber).toUpperCase();
        if (!carrierName || carrierName.length > 80) {
            return sendError(res, 400, "Enter a valid courier company name (maximum 80 characters).");
        }
        if (!trackingNumber || trackingNumber.length > 80 || !/^[A-Z0-9][A-Z0-9-]*$/.test(trackingNumber)) {
            return sendError(res, 400, "Enter a valid AWB or tracking number.");
        }

        order.shippingLabel = {
            carrierName,
            trackingNumber,
            generatedAt: new Date()
        };
        await order.save();

        return res.json({
            success: true,
            message: "Shipping label details saved. You can now print the label.",
            order
        });
    } catch (error) {
        console.error("Save shipping label error:", error);
        return sendError(res, 500, "Unable to save shipping label details.");
    }
};


/* =====================================================
   6. CALCULATE / SAVE ORDER SHIPPING QUOTE
   Admin only. All courier charges are calculated server-side.
   ===================================================== */

export const updateOrderShipping = async (req, res) => {
    try {
        const identifier = String(req.params.id || "");
        const orderQuery = mongoose.isValidObjectId(identifier)
            ? Order.findById(identifier)
            : Order.findOne({ orderNumber: identifier });
        const order = await orderQuery.populate("items.product", "category shipping");

        if (!order) return sendError(res, 404, "Order not found.");
        order.items.forEach(item => {
            item.shippingType = resolveOrderItemShippingType(item);
            if (item.product?.shipping) {
                item.packageWeightKg = item.packageWeightKg ?? item.product.shipping.packageWeightKg ?? null;
                item.packageLengthCm = item.packageLengthCm ?? item.product.shipping.packageLengthCm ?? null;
                item.packageWidthCm = item.packageWidthCm ?? item.product.shipping.packageWidthCm ?? null;
                item.packageHeightCm = item.packageHeightCm ?? item.product.shipping.packageHeightCm ?? null;
                item.packagingProfileId = item.packagingProfileId || item.product.shipping.packagingProfileId || "";
            }
        });
        if (["shipped", "delivered", "cancelled"].includes(order.orderStatus) || ["confirmed", "dispatched"].includes(order.shippingStatus)) {
            return sendError(res, 409, "Shipping cannot be changed after customer confirmation or dispatch.");
        }

        const packagesInput = req.body?.packages;
        if (!Array.isArray(packagesInput) || packagesInput.length > 20) {
            return sendError(res, 400, "Shipping packages must be a list of up to 20 parcels.");
        }

        const settings = await ShippingSettings.findById("shipping-settings").lean();
        if (!settings) return sendError(res, 400, "Configure shipping settings before quoting an order.");

        const containsLiveAquatic = order.items.some(item => item.shippingType === "live_aquatic");
        const containsStandard = order.items.some(item => ["standard", "fragile", "oversized"].includes(item.shippingType));
        const containsManualQuote = order.items.some(item => item.shippingType === "manual_quote");
        const onlyServices = order.items.every(item => item.shippingType === "service");
        if (onlyServices) return sendError(res, 400, "This order contains services only and does not require parcel shipping.");

        const manualQuoteInput = req.body?.manualQuote || {};
        let manualQuoteAmount = 0;
        let manualQuoteNote = "";
        if (containsManualQuote) {
            if (manualQuoteInput.amount === "" || manualQuoteInput.amount === null || manualQuoteInput.amount === undefined) {
                return sendError(res, 400, "Enter the manual shipping quotation amount.");
            }
            manualQuoteAmount = Number(manualQuoteInput.amount);
            manualQuoteNote = cleanString(manualQuoteInput.note);
            if (!Number.isFinite(manualQuoteAmount) || manualQuoteAmount < 0 || manualQuoteAmount > 10000000) {
                return sendError(res, 400, "Enter a valid manual shipping quotation amount.");
            }
            if (!manualQuoteNote || manualQuoteNote.length > 300) {
                return sendError(res, 400, "Add a short note describing the manual shipping quotation.");
            }
        } else if (manualQuoteInput.amount !== undefined || manualQuoteInput.note) {
            return sendError(res, 400, "A manual shipping quotation was supplied for an order that does not require one.");
        }

        if (packagesInput.length === 0 && (containsLiveAquatic || containsStandard)) {
            return sendError(res, 400, "Add the final measured parcel details for the physical items in this order.");
        }
        if (packagesInput.length === 0 && !containsManualQuote) {
            return sendError(res, 400, "Add at least one shipping package.");
        }
        if (packagesInput.length > 0 && !containsLiveAquatic && !containsStandard) {
            return sendError(res, 400, "This order does not contain physical parcel items.");
        }

        const roundMoney = value => Math.round((value + Number.EPSILON) * 100) / 100;
        const roundWeight = (weight, service) => {
            const minimum = Number(service.minimumChargeableWeightKg || 0);
            const increment = Number(service.billingIncrementKg || 0);
            const adjusted = Math.max(weight, minimum);
            if (service.roundingMode === "exact" || !increment) return adjusted;
            const units = adjusted / increment;
            return (service.roundingMode === "nearest" ? Math.round(units) : Math.ceil(units - 1e-10)) * increment;
        };

        const shippingPackages = [];
        let courierCost = 0;
        let packagingMaterialCost = 0;

        for (let index = 0; index < packagesInput.length; index++) {
            const input = packagesInput[index] || {};
            const packageType = String(input.packageType || (containsLiveAquatic && !containsStandard ? "live_aquatic" : "standard"));
            const permittedPackageTypes = [
                ...(containsLiveAquatic ? ["live_aquatic"] : []),
                ...(containsStandard ? ["standard"] : [])
            ];
            if (!permittedPackageTypes.includes(packageType)) {
                return sendError(res, 400, `Choose a valid parcel type for package ${index + 1}.`);
            }

            const service = (settings.carrierServices || []).find(item =>
                item.serviceId === String(input.carrierServiceId || "") && item.enabled !== false
            );
            if (!service) return sendError(res, 400, `Select an enabled courier service for package ${index + 1}.`);
            if (packageType === "live_aquatic" && service.acceptsLiveAquatic !== true) {
                return sendError(res, 400, `${service.carrierName} — ${service.serviceName} is not marked as approved for live aquatic shipments.`);
            }
            if (packageType === "standard" && service.acceptsStandardShipments === false) {
                return sendError(res, 400, `${service.carrierName} — ${service.serviceName} does not accept standard parcels.`);
            }

            const destinationPin = String(order.shippingAddress?.postalCode || "").replace(/\D/g, "");
            const serviceRates = service.zoneRates || [];
            const hasPinMappings = serviceRates.some(rate =>
                (rate.postalCodes || []).length || (rate.postalCodePrefixes || []).length
            );
            let mappedRates = [];
            if (hasPinMappings && destinationPin) {
                const exactRates = serviceRates.filter(rate => (rate.postalCodes || []).includes(destinationPin));
                if (exactRates.length) {
                    mappedRates = exactRates;
                } else {
                    const prefixMatches = serviceRates.flatMap(rate =>
                        (rate.postalCodePrefixes || [])
                            .filter(prefix => destinationPin.startsWith(prefix))
                            .map(prefix => ({ rate, prefix }))
                    ).sort((a, b) => b.prefix.length - a.prefix.length);
                    if (prefixMatches.length) mappedRates = [prefixMatches[0].rate];
                }
            }
            if (hasPinMappings && !mappedRates.length) {
                return sendError(res, 400, `No configured ${service.carrierName} rate zone covers destination PIN ${destinationPin || "code"} for package ${index + 1}.`);
            }

            const requestedZoneCode = String(input.zoneCode || "").trim().toUpperCase();
            if (mappedRates.length && requestedZoneCode && !mappedRates.some(rate => rate.zoneCode === requestedZoneCode)) {
                return sendError(res, 400, `The selected rate zone does not match destination PIN ${destinationPin}.`);
            }
            const zoneCode = requestedZoneCode || mappedRates[0]?.zoneCode || "";
            const rate = serviceRates.find(item => item.zoneCode === zoneCode);
            if (!rate) return sendError(res, 400, `Select a valid destination rate zone for package ${index + 1}.`);

            const requestedProfileId = String(input.profileId || "");
            const profile = (settings.packagingProfiles || []).find(item =>
                item.profileId === requestedProfileId && item.enabled !== false
            );
            if (requestedProfileId && !profile) {
                return sendError(res, 400, `The selected packaging profile for package ${index + 1} is no longer available.`);
            }
            if (profile && (
                (packageType === "live_aquatic" && profile.profileType !== "live_aquatic") ||
                (packageType === "standard" && profile.profileType === "live_aquatic")
            )) {
                return sendError(res, 400, `The selected packaging profile is not compatible with parcel ${index + 1}.`);
            }
            const lengthCm = Number(input.lengthCm ?? profile?.lengthCm);
            const widthCm = Number(input.widthCm ?? profile?.widthCm);
            const heightCm = Number(input.heightCm ?? profile?.heightCm);
            const actualWeightKg = Number(input.actualWeightKg);

            if (![lengthCm, widthCm, heightCm, actualWeightKg].every(Number.isFinite) ||
                lengthCm <= 0 || widthCm <= 0 || heightCm <= 0 || actualWeightKg <= 0) {
                return sendError(res, 400, `Enter positive external dimensions and final gross weight for package ${index + 1}.`);
            }
            if (profile?.maxGrossWeightKg > 0 && actualWeightKg > profile.maxGrossWeightKg) {
                return sendError(res, 400, `Package ${index + 1} exceeds the selected packaging profile's maximum gross weight.`);
            }

            const divisor = Number(service.volumetricDivisor || 5000);
            const volumetricWeightKg = (lengthCm * widthCm * heightCm) / divisor;
            const rawChargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);
            const billableWeightKg = roundWeight(rawChargeableWeightKg, service);
            const courierCharge = roundMoney(
                Number(rate.baseRate || 0) +
                Math.max(0, billableWeightKg - Number(rate.baseWeightKg || 0)) * Number(rate.additionalRatePerKg || 0)
            );
            const materialCost = roundMoney(Number(profile?.materialCost || 0));

            courierCost += courierCharge;
            packagingMaterialCost += materialCost;

            shippingPackages.push({
                packageId: String(input.packageId || `PKG-${Date.now()}-${index + 1}`).slice(0, 100),
                profileId: profile?.profileId || "",
                profileName: profile?.name || String(input.profileName || "Custom package").slice(0, 80),
                carrierServiceId: service.serviceId,
                carrierName: service.carrierName,
                serviceName: service.serviceName,
                packageType,
                zoneCode,
                lengthCm,
                widthCm,
                heightCm,
                actualWeightKg,
                volumetricWeightKg: roundMoney(volumetricWeightKg),
                rawChargeableWeightKg: roundMoney(rawChargeableWeightKg),
                billableWeightKg: roundMoney(billableWeightKg),
                courierCharge,
                packagingMaterialCost: materialCost
            });
        }

        courierCost = roundMoney(courierCost);
        packagingMaterialCost = roundMoney(packagingMaterialCost);
        const specialHandlingFee = containsLiveAquatic
            ? roundMoney(Number(settings.liveAquatic?.specialHandlingFee || 0))
            : 0;
        manualQuoteAmount = roundMoney(manualQuoteAmount);
        const shippingFee = roundMoney(courierCost + packagingMaterialCost + specialHandlingFee + manualQuoteAmount);
        const discount = roundMoney(Number(order.discount || 0));

        order.shippingPackages = shippingPackages;
        order.shippingBreakdown = {
            courierCost,
            packagingMaterialCost,
            specialHandlingFee,
            manualQuoteAmount,
            manualQuoteNote,
            quotedAt: new Date()
        };
        order.shippingFee = shippingFee;
        order.total = roundMoney(Number(order.subtotal || 0) + shippingFee - discount);
        order.shippingStatus = "quoted";
        await order.save();

        return res.json({
            success: true,
            message: "Shipping quote calculated and saved. Confirm the final amount with the customer before dispatch.",
            order
        });
    } catch (error) {
        console.error("Update order shipping quote error:", error);
        return sendError(res, 500, "Unable to calculate shipping quote.");
    }
};


/* =====================================================
   7. CONFIRM CUSTOMER ACCEPTANCE OF SHIPPING QUOTE
   Admin only. Customer agreement must be obtained outside this action.
   ===================================================== */

export const confirmOrderShipping = async (req, res) => {
    try {
        const identifier = String(req.params.id || "");
        const order = mongoose.isValidObjectId(identifier)
            ? await Order.findById(identifier)
            : await Order.findOne({ orderNumber: identifier });

        if (!order) return sendError(res, 404, "Order not found.");
        const hasManualQuote = Number(order.shippingBreakdown?.manualQuoteAmount || 0) >= 0 &&
            Boolean(order.shippingBreakdown?.manualQuoteNote);
        if (order.shippingStatus !== "quoted" || (!order.shippingPackages?.length && !hasManualQuote)) {
            return sendError(res, 409, "Calculate or save a manual shipping quote before recording customer confirmation.");
        }
        if (["shipped", "delivered", "cancelled"].includes(order.orderStatus)) {
            return sendError(res, 409, "Shipping confirmation cannot be changed after dispatch or order closure.");
        }

        order.shippingStatus = "confirmed";
        await order.save();

        return res.json({
            success: true,
            message: "Customer confirmation recorded. The order can now be marked as dispatched.",
            order
        });
    } catch (error) {
        console.error("Confirm order shipping error:", error);
        return sendError(res, 500, "Unable to record shipping confirmation.");
    }
};


/* =====================================================
   8. UPDATE ORDER STATUS
   Admin only
   ===================================================== */

export const updateOrderStatus = async (req, res) => {
    let session;

    try {
        const { orderStatus } = req.body || {};
        const note = req.body?.note;

        if (!VALID_STATUSES.includes(orderStatus)) {
            return sendError(res, 400, "Invalid order status.");
        }
        if (note !== undefined && (typeof note !== "string" || note.length > 500)) {
            return sendError(res, 400, "Status note must be 500 characters or fewer.");
        }
        if (!mongoose.isValidObjectId(req.params.id)) {
            return sendError(res, 400, "Invalid order ID.");
        }

        const cleanNote = cleanString(note);
        const orderId = req.params.id;
        const currentOrder = await Order.findById(orderId).select("orderStatus shippingStatus items paymentStatus");
        if (!currentOrder) return sendError(res, 404, "Order not found.");

        if (currentOrder.orderStatus === orderStatus) {
            return res.status(200).json({
                success: true,
                message: "Order is already in this status.",
                order: await Order.findById(orderId)
            });
        }

        if (orderStatus !== "cancelled" && currentOrder.paymentStatus !== "paid") {
            return sendError(res, 409, "This order cannot be processed until Razorpay payment is verified.");
        }

        const allowedTransitions = STATUS_TRANSITIONS[currentOrder.orderStatus] || [];
        if (!allowedTransitions.includes(orderStatus)) {
            return sendError(res, 400, "This order status change is not allowed.");
        }

        const needsParcelShipping = currentOrder.items.some(item => item.shippingType !== "service");
        if (orderStatus === "shipped" && needsParcelShipping && currentOrder.shippingStatus !== "confirmed") {
            return sendError(res, 409, "Record customer approval of the shipping quote before marking this order as dispatched.");
        }

        const historyEntry = {
            status: orderStatus,
            note: cleanNote || `Order status changed to ${orderStatus}.`,
            changedAt: new Date()
        };

        // Normal status changes use a conditional atomic update. This works on
        // standalone MongoDB as well as replica sets and prevents stale updates.
        // Cancellation still uses a transaction because it must restore stock.
        if (orderStatus !== "cancelled") {
            const update = {
                $set: { orderStatus },
                $push: { statusHistory: historyEntry }
            };
            if (orderStatus === "shipped" && needsParcelShipping) {
                update.$set.shippingStatus = "dispatched";
            }

            const updatedOrder = await Order.findOneAndUpdate(
                {
                    _id: orderId,
                    orderStatus: currentOrder.orderStatus,
                    ...(orderStatus === "shipped" && needsParcelShipping
                        ? { shippingStatus: "confirmed" }
                        : {})
                },
                update,
                { new: true, runValidators: true }
            );

            if (!updatedOrder) {
                return sendError(res, 409, "This order was updated by another admin. Refresh and try again.");
            }

            if (updatedOrder.customerAccount) {
                try {
                    await syncCustomerRecognition(updatedOrder.customerAccount);
                } catch (recognitionError) {
                    console.error("Customer recognition sync after order status update failed:", recognitionError);
                }
            }

            return res.status(200).json({
                success: true,
                message: "Order status updated successfully.",
                order: updatedOrder
            });
        }

        session = await mongoose.startSession();
        let updatedOrder = null;
        let transitionError = null;

        await session.withTransaction(async () => {
            const order = await Order.findOne({
                _id: orderId,
                orderStatus: currentOrder.orderStatus
            }).session(session);

            if (!order) {
                transitionError = "ORDER_CHANGED";
                return;
            }

            for (const item of order.items) {
                const stockUpdate = await Product.updateOne(
                    { _id: item.product },
                    { $inc: { stock: item.quantity } },
                    { session }
                );
                if (stockUpdate.matchedCount !== 1) {
                    throw new Error("PRODUCT_STOCK_RESTORE_FAILED");
                }
            }

            order.orderStatus = "cancelled";
            order.statusHistory.push(historyEntry);
            updatedOrder = await order.save({ session });
        });

        if (transitionError === "ORDER_CHANGED") {
            return sendError(res, 409, "This order was updated by another admin. Refresh and try again.");
        }

        if (updatedOrder?.customerAccount) {
            try {
                await syncCustomerRecognition(updatedOrder.customerAccount);
            } catch (recognitionError) {
                console.error("Customer recognition sync after order cancellation failed:", recognitionError);
            }
        }

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully.",
            order: updatedOrder
        });
    } catch (error) {
        console.error("Update order status error:", error);

        if (error.message === "PRODUCT_STOCK_RESTORE_FAILED") {
            return sendError(res, 500, "Unable to restore product stock. Order was not cancelled.");
        }

        if (
            error.code === 20 ||
            error.codeName === "IllegalOperation" ||
            /Transaction numbers are only allowed|does not support transactions/i.test(error.message || "")
        ) {
            return sendError(
                res,
                503,
                "Order cancellation requires MongoDB transactions. Use MongoDB Atlas or a replica-set MongoDB deployment."
            );
        }

        return sendError(res, 500, "Unable to update order status.");
    } finally {
        if (session) await session.endSession();
    }
};

/* =====================================================
   7. GET ORDER STATISTICS
   Admin only
   ===================================================== */

export const getOrderStats = async (req, res) => {
    try {
        const timeZone = "Asia/Kolkata";
        const dateParts = new Intl.DateTimeFormat("en-CA", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date()).reduce((parts, part) => {
            if (part.type !== "literal") parts[part.type] = part.value;
            return parts;
        }, {});
        const todayKey = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
        const toUtcFromIndiaDate = dateKey => new Date(`${dateKey}T00:00:00+05:30`);
        const shiftDateKey = (dateKey, years, months, days) => {
            const [year, month, day] = dateKey.split("-").map(Number);
            const base = new Date(Date.UTC(year + years, month - 1 + months, 1));
            const lastDay = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
            base.setUTCDate(Math.min(day, lastDay) + days);
            return `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, "0")}-${String(base.getUTCDate()).padStart(2, "0")}`;
        };

        const summaryRange = String(req.query.summaryRange || "today");
        let summaryStartKey = todayKey;
        let summaryEndKey = shiftDateKey(todayKey, 0, 0, 1);
        if (summaryRange === "30d") summaryStartKey = shiftDateKey(todayKey, 0, 0, -29);
        else if (summaryRange === "6m") summaryStartKey = shiftDateKey(todayKey, 0, -6, 0);
        else if (summaryRange === "1y") summaryStartKey = shiftDateKey(todayKey, -1, 0, 0);
        else if (summaryRange === "date") {
            const selectedDate = String(req.query.summaryDate || "");
            if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(selectedDate) ||
                selectedDate > todayKey ||
                toUtcFromIndiaDate(selectedDate).toISOString().slice(0, 10) !== selectedDate) {
                return sendError(res, 400, "Select a valid date that is not in the future.");
            }
            summaryStartKey = selectedDate;
            summaryEndKey = shiftDateKey(selectedDate, 0, 0, 1);
        } else if (summaryRange !== "today") {
            return sendError(res, 400, "Invalid dashboard summary date range.");
        }

        const summaryMatch = {
            createdAt: {
                $gte: toUtcFromIndiaDate(summaryStartKey),
                $lt: toUtcFromIndiaDate(summaryEndKey)
            }
        };
        const summaryRangeLabel = summaryRange === "date" ? summaryStartKey : summaryRange;
        const isLifetime = req.query.range === "lifetime";
        const requestedDays = Number.parseInt(req.query.range, 10);
        const days = requestedDays === 30 ? 30 : 7;
        const rangeStart = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
        const insightsMatch = isLifetime ? {} : { createdAt: { $gte: rangeStart } };
        const trendDateFormat = isLifetime ? "%Y-%m-01" : "%Y-%m-%d";
        const [
            totalOrders,
            pendingOrders,
            confirmedOrders,
            processingOrders,
            shippedOrders,
            deliveredOrders,
            cancelledOrders,
            paidOrders,
            revenueResult,
            outOfStockProducts,
            lowStockProducts,
            summaryTotalOrders,
            summaryPaidOrders,
            summaryRevenueResult,
            rangeTotals,
            dailyTrend
        ] = await Promise.all([
            Order.countDocuments(),
            Order.countDocuments({ orderStatus: "pending" }),
            Order.countDocuments({ orderStatus: "confirmed" }),
            Order.countDocuments({ orderStatus: { $in: ["processing", "confirmed"] } }),
            Order.countDocuments({ orderStatus: "shipped" }),
            Order.countDocuments({ orderStatus: "delivered" }),
            Order.countDocuments({ orderStatus: "cancelled" }),
            Order.countDocuments({ paymentStatus: "paid" }),
            Order.aggregate([
                { $match: { paymentStatus: "paid", orderStatus: { $ne: "cancelled" } } },
                { $group: { _id: null, revenue: { $sum: "$total" } } }
            ]),
            Product.countDocuments({ isActive: true, stock: 0 }),
            Product.countDocuments({ isActive: true, stock: { $gt: 0, $lte: 5 } }),
            Order.countDocuments(summaryMatch),
            Order.countDocuments({ ...summaryMatch, paymentStatus: "paid" }),
            Order.aggregate([
                { $match: { ...summaryMatch, paymentStatus: "paid", orderStatus: { $ne: "cancelled" } } },
                { $group: { _id: null, revenue: { $sum: "$total" } } }
            ]),
            Order.aggregate([
                { $match: insightsMatch },
                { $group: {
                    _id: null,
                    totalOrders: { $sum: 1 },
                    paidOrders: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
                    cancelledOrders: { $sum: { $cond: [{ $eq: ["$orderStatus", "cancelled"] }, 1, 0] } },
                    sales: { $sum: { $cond: [{ $and: [{ $eq: ["$paymentStatus", "paid"] }, { $ne: ["$orderStatus", "cancelled"] }] }, "$total", 0] } }
                } }
            ]),
            Order.aggregate([
                { $match: insightsMatch },
                { $group: {
                    _id: { $dateToString: { format: trendDateFormat, date: "$createdAt", timezone: "Asia/Kolkata" } },
                    orders: { $sum: 1 },
                    sales: { $sum: { $cond: [{ $and: [{ $eq: ["$paymentStatus", "paid"] }, { $ne: ["$orderStatus", "cancelled"] }] }, "$total", 0] } }
                } },
                { $sort: { _id: 1 } }
            ])
        ]);

        return res.status(200).json({
            success: true,
            stats: {
                totalOrders,
                pendingOrders,
                confirmedOrders,
                processingOrders,
                shippedOrders,
                deliveredOrders,
                cancelledOrders,
                paidOrders,
                revenue: roundMoney(revenueResult[0]?.revenue || 0),
                summary: {
                    range: summaryRangeLabel,
                    startDate: summaryStartKey,
                    endDate: shiftDateKey(summaryEndKey, 0, 0, -1),
                    totalOrders: summaryTotalOrders,
                    paidOrders: summaryPaidOrders,
                    revenue: roundMoney(summaryRevenueResult[0]?.revenue || 0)
                },
                outOfStockProducts,
                lowStockProducts,
                insights: {
                    rangeDays: isLifetime ? null : days,
                    range: isLifetime ? "lifetime" : `${days}d`,
                    totalOrders: rangeTotals[0]?.totalOrders || 0,
                    paidOrders: rangeTotals[0]?.paidOrders || 0,
                    cancelledOrders: rangeTotals[0]?.cancelledOrders || 0,
                    sales: roundMoney(rangeTotals[0]?.sales || 0),
                    daily: dailyTrend.map(item => ({
                        date: item._id,
                        orders: item.orders,
                        sales: roundMoney(item.sales)
                    }))
                }
            }
        });
    } catch (error) {
        console.error("Order statistics error:", error);
        return sendError(res, 500, "Unable to retrieve order statistics.");
    }
};