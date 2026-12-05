import { getCustomerAnalytics, getCustomerPurchaseHistory } from "../services/analytics/customerAnalyticsService.js";

export async function customerAnalytics(req, res) {
    try {
        return res.status(200).json({ success: true, ...await getCustomerAnalytics(req.query) });
    } catch (error) {
        if (error.statusCode === 400) return res.status(400).json({ success: false, message: error.message });
        console.error("Customer analytics:", error);
        return res.status(500).json({ success: false, message: "Unable to retrieve customer analytics." });
    }
}

export async function customerPurchaseHistory(req, res) {
    try {
        return res.status(200).json({ success: true, ...await getCustomerPurchaseHistory(req.body?.customerKey) });
    } catch (error) {
        if (error.statusCode === 400) return res.status(400).json({ success: false, message: error.message });
        console.error("Customer purchase history:", error);
        return res.status(500).json({ success: false, message: "Unable to retrieve customer purchase history." });
    }
}
