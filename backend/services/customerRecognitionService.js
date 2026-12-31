import Customer from "../models/Customer.js";
import Order from "../models/Order.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import CustomerHelpfulEndorsement from "../models/CustomerHelpfulEndorsement.js";
import CustomerRecognitionCounter from "../models/CustomerRecognitionCounter.js";
import {
    CUSTOMER_BADGE_DEFINITIONS,
    resolveCustomerBadgeKeys,
    isQualifyingPaymentTransaction,
    serializeCustomerBadges
} from "../utils/customerRecognitionRules.js";

const QUALIFYING_ORDER_FILTER = customerId => ({
    customerAccount: customerId,
    paymentStatus: "paid",
    orderStatus: { $ne: "cancelled" },
    refundStatus: { $nin: ["queued", "processing", "refunded", "requires_review"] }
});

async function reserveEarlySupporterSequence(customerId) {
    const claim = await Customer.findOneAndUpdate(
        {
            _id: customerId,
            accountStatus: "active",
            emailVerified: true,
            earlySupporterEvaluatedAt: null
        },
        { $set: { earlySupporterEvaluatedAt: new Date() } },
        { new: true }
    ).select("_id");

    if (!claim) return null;

    try {
        // The equality selector seeds the singleton key during an upsert.
        // A unique key plus retry handles concurrent first-time claims.
        let counter;
        try {
            counter = await CustomerRecognitionCounter.findOneAndUpdate(
                { key: "early_supporter" },
                { $inc: { value: 1 } },
                { new: true, upsert: true, setDefaultsOnInsert: true }
            );
        } catch (error) {
            if (error.code !== 11000) throw error;
            counter = await CustomerRecognitionCounter.findOneAndUpdate(
                { key: "early_supporter" },
                { $inc: { value: 1 } },
                { new: true }
            );
        }

        if (!counter || !Number.isInteger(counter.value)) {
            throw new Error("EARLY_SUPPORTER_SEQUENCE_UNAVAILABLE");
        }

        const update = await Customer.updateOne(
            { _id: customerId, earlySupporterSequence: null },
            { $set: { earlySupporterSequence: counter.value } }
        );
        if (update.matchedCount !== 1) {
            const existing = await Customer.findById(customerId)
                .select("+earlySupporterSequence");
            return Number.isInteger(existing?.earlySupporterSequence)
                ? existing.earlySupporterSequence
                : null;
        }

        return counter.value;
    } catch (error) {
        // A failed sequence allocation must remain retryable on the next verified payment callback.
        await Customer.updateOne(
            { _id: customerId, earlySupporterSequence: null },
            { $set: { earlySupporterEvaluatedAt: null } }
        ).catch(() => {});
        throw error;
    }
}

export async function countVerifiedCustomerEndorsements(recipientCustomerId) {
    const endorsements = await CustomerHelpfulEndorsement.find({
        recipientCustomer: recipientCustomerId
    }).select("endorserCustomer").lean();
    const endorserIds = [...new Set(endorsements.map(item => String(item.endorserCustomer)).filter(Boolean))];
    if (!endorserIds.length) return 0;

    return Customer.countDocuments({
        _id: { $in: endorserIds },
        accountStatus: "active",
        emailVerified: true
    });
}

export async function syncCustomerRecognition(customerId, { assignEarlySupporter = false } = {}) {
    if (!customerId) return null;

    const customer = await Customer.findById(customerId)
        .select("accountStatus emailVerified aquariumShowcase recognitionBadges +earlySupporterEvaluatedAt +earlySupporterSequence");
    if (!customer || customer.accountStatus !== "active" || !customer.emailVerified) return null;

    const qualifyingOrderIds = await Order.distinct("_id", QUALIFYING_ORDER_FILTER(customer._id));
    const verifiedTransactions = qualifyingOrderIds.length
        ? await PaymentTransaction.find({
            order: { $in: qualifyingOrderIds },
            status: { $in: ["success", "partially_refunded"] },
            lastVerifiedAt: { $type: "date" }
        }).select("status amount refundedAmount lastVerifiedAt").lean()
        : [];
    const hasQualifyingPurchase = verifiedTransactions.some(isQualifyingPaymentTransaction);

    let earlySupporterSequence = Number.isInteger(customer.earlySupporterSequence)
        ? customer.earlySupporterSequence
        : null;

    if (assignEarlySupporter && hasQualifyingPurchase && !customer.earlySupporterEvaluatedAt) {
        const reservedSequence = await reserveEarlySupporterSequence(customer._id);
        if (reservedSequence !== null) {
            earlySupporterSequence = reservedSequence;
            customer.earlySupporterSequence = reservedSequence;
            customer.earlySupporterEvaluatedAt = new Date();
        } else {
            // Another payment callback may have claimed the cohort position first.
            const latestClaim = await Customer.findById(customer._id)
                .select("+earlySupporterEvaluatedAt +earlySupporterSequence");
            if (latestClaim) {
                customer.earlySupporterSequence = latestClaim.earlySupporterSequence;
                customer.earlySupporterEvaluatedAt = latestClaim.earlySupporterEvaluatedAt;
                earlySupporterSequence = Number.isInteger(latestClaim.earlySupporterSequence)
                    ? latestClaim.earlySupporterSequence
                    : null;
            }
        }
    }

    const approvedAquariumContributions = (customer.aquariumShowcase || [])
        .filter(item => item.verificationStatus === "approved" && item.verifiedAt)
        .length;
    const helpfulEndorsements = await countVerifiedCustomerEndorsements(customer._id);

    const eligibleKeys = resolveCustomerBadgeKeys({
        hasQualifyingPurchase,
        earlySupporterSequence,
        approvedAquariumContributions,
        helpfulEndorsements
    });
    const existing = new Map((customer.recognitionBadges || []).map(item => [item.key, item]));
    const now = new Date();

    customer.recognitionBadges = eligibleKeys.map(key => {
        const previous = existing.get(key);
        return previous || { key, awardedAt: now };
    });

    await customer.save();

    const badgeProgress = {
        approvedAquariumContributions,
        aquariumEnthusiastRequired: 1,
        verifiedAquariumContributorRequired: 3,
        helpfulEndorsements,
        helpfulCommunityMemberRequired: 5,
        hasQualifyingPurchase
    };

    return {
        badges: serializeCustomerBadges(customer.recognitionBadges),
        progress: badgeProgress
    };
}

export function getCustomerRecognitionPresentation(recognition) {
    return {
        badges: serializeCustomerBadges(recognition?.badges || []),
        progress: recognition?.progress || {
            approvedAquariumContributions: 0,
            aquariumEnthusiastRequired: 1,
            verifiedAquariumContributorRequired: 3,
            helpfulEndorsements: 0,
            helpfulCommunityMemberRequired: 5,
            hasQualifyingPurchase: false
        }
    };
}

export const CUSTOMER_RECOGNITION_BADGE_KEYS = CUSTOMER_BADGE_DEFINITIONS.map(item => item.key);
