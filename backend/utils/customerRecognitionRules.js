export const EARLY_SUPPORTER_LIMIT = 100;
export const AQUARIUM_ENTHUSIAST_SETUP_COUNT = 1;
export const VERIFIED_AQUARIUM_CONTRIBUTOR_SETUP_COUNT = 3;
export const HELPFUL_COMMUNITY_ENDORSEMENT_COUNT = 5;

export const CUSTOMER_BADGE_DEFINITIONS = Object.freeze([
    {
        key: "early_supporter",
        name: "Early Supporter",
        description: "One of the first 100 verified customers to complete a paid purchase after the recognition program launched.",
        icon: "fa-seedling"
    },
    {
        key: "first_purchase",
        name: "First Purchase",
        description: "Completed a payment verified by MIZUMI.",
        icon: "fa-bag-shopping"
    },
    {
        key: "aquarium_enthusiast",
        name: "Aquarium Enthusiast",
        description: "Shared an aquarium setup approved by the MIZUMI team.",
        icon: "fa-fish-fins"
    },
    {
        key: "verified_aquarium_contributor",
        name: "Verified Aquarium Contributor",
        description: "Contributed three aquarium setups approved by the MIZUMI team.",
        icon: "fa-certificate"
    },
    {
        key: "helpful_community_member",
        name: "Helpful Community Member",
        description: "Received helpful endorsements from five different verified customers.",
        icon: "fa-heart"
    }
]);

export function resolveCustomerBadgeKeys({
    hasQualifyingPurchase = false,
    earlySupporterSequence = null,
    approvedAquariumContributions = 0,
    helpfulEndorsements = 0
} = {}) {
    const approvedSetups = Math.max(0, Number(approvedAquariumContributions) || 0);
    const helpfulCount = Math.max(0, Number(helpfulEndorsements) || 0);
    const keys = [];

    if (hasQualifyingPurchase && Number.isInteger(earlySupporterSequence) &&
        earlySupporterSequence >= 1 && earlySupporterSequence <= EARLY_SUPPORTER_LIMIT) {
        keys.push("early_supporter");
    }
    if (hasQualifyingPurchase) keys.push("first_purchase");
    if (approvedSetups >= AQUARIUM_ENTHUSIAST_SETUP_COUNT) keys.push("aquarium_enthusiast");
    if (approvedSetups >= VERIFIED_AQUARIUM_CONTRIBUTOR_SETUP_COUNT) {
        keys.push("verified_aquarium_contributor");
    }
    if (helpfulCount >= HELPFUL_COMMUNITY_ENDORSEMENT_COUNT) {
        keys.push("helpful_community_member");
    }

    return keys;
}


export function isQualifyingPaymentTransaction(transaction) {
    const amount = Number(transaction?.amount);
    const refundedAmount = Number(transaction?.refundedAmount ?? 0);
    const verifiedAt = transaction?.lastVerifiedAt;

    return ["success", "partially_refunded"].includes(transaction?.status) &&
        verifiedAt instanceof Date &&
        Number.isFinite(verifiedAt.getTime()) &&
        Number.isFinite(amount) &&
        amount > 0 &&
        Number.isFinite(refundedAmount) &&
        refundedAmount >= 0 &&
        refundedAmount < amount;
}

export function serializeCustomerBadges(badges = []) {
    const definitions = new Map(CUSTOMER_BADGE_DEFINITIONS.map(item => [item.key, item]));
    return (Array.isArray(badges) ? badges : []).flatMap(badge => {
        const definition = definitions.get(badge?.key);
        return definition ? [{ ...definition, awardedAt: badge.awardedAt || null }] : [];
    });
}
