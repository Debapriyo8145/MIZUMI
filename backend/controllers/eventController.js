import { ingestCustomerEvents } from "../services/merchandising/eventTrackingService.js";

const BOT_USER_AGENT = /bot|crawler|spider|scraper|headless|slurp|facebookexternalhit|preview/i;

export async function ingestEvents(req, res) {
    try {
        if (BOT_USER_AGENT.test(String(req.get("user-agent") || ""))) {
            return res.status(202).json({ success: true, accepted: 0, duplicates: 0, ignored: true });
        }
        if (!Array.isArray(req.body?.events)) {
            return res.status(400).json({ success: false, message: "Send an events array." });
        }
        const result = await ingestCustomerEvents(req.body.events, req.customer?._id || null);
        return res.status(202).json({ success: true, ...result });
    } catch (error) {
        if (error.statusCode === 400) return res.status(400).json({ success: false, message: error.message });
        if (error.statusCode === 409) return res.status(409).json({
            success: false,
            code: error.code || "VISITOR_ID_CONFLICT",
            rotateVisitorId: true,
            message: error.message
        });
        console.error("Merchandising event ingestion failed:", error);
        return res.status(500).json({ success: false, message: "Unable to record customer activity." });
    }
}
