import { getSalesAnalytics } from "../services/analytics/salesAnalyticsService.js";

export async function salesAnalytics(req, res) {
    try {
        return res.status(200).json({ success: true, ...await getSalesAnalytics(req.query) });
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Sales analytics:", error);
        return res.status(500).json({ success: false, message: "Unable to retrieve sales analytics." });
    }
}
