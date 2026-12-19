import { getCustomerIntelligence, linkCustomerVisitor } from "../services/merchandising/customerIntelligenceService.js";

export async function getMyIntelligence(req, res) {
    try {
        const profile = await getCustomerIntelligence(req.customer._id);
        return res.status(200).json({ success: true, profile });
    } catch (error) {
        if (error.statusCode === 400) return res.status(400).json({ success: false, message: error.message });
        console.error("Customer intelligence retrieval failed:", error);
        return res.status(500).json({ success: false, message: "Unable to retrieve your product interests right now." });
    }
}

export async function linkMyVisitorIdentity(req, res) {
    try {
        const profile = await linkCustomerVisitor(req.customer._id, req.body?.visitorId);
        return res.status(200).json({ success: true, linked: true, customerId: String(req.customer._id), visitorIdentityCount: profile.visitorIdentityCount });
    } catch (error) {
        if (error.statusCode === 400 || error.statusCode === 409 || error.statusCode === 503) {
            return res.status(error.statusCode).json({
                success: false,
                code: error.code || "INVALID_VISITOR_ID",
                rotateVisitorId: error.code === "VISITOR_ID_ALREADY_LINKED",
                message: error.message
            });
        }
        console.error("Customer identity linking failed:", error);
        return res.status(error.statusCode || 500).json({
            success: false,
            message: "Unable to link this browser to your customer profile."
        });
    }
}
