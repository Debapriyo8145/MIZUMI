export const roundMoney = value =>
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export function getMinimumPurchaseStatus(subtotal, minimumPurchaseAmount) {
    const safeSubtotal = roundMoney(subtotal);
    const safeMinimum = roundMoney(minimumPurchaseAmount);
    const remainingAmount = roundMoney(Math.max(0, safeMinimum - safeSubtotal));

    return {
        eligible: safeMinimum === 0 || safeSubtotal >= safeMinimum,
        subtotal: safeSubtotal,
        minimumPurchaseAmount: safeMinimum,
        remainingAmount
    };
}
