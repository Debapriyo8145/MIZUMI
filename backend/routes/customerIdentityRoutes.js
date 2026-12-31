import express from "express";
import { protectAdmin } from "../middleware/authMiddleware.js";
import {
    protectCustomer,
    optionalProtectCustomer
} from "../middleware/customerAuthMiddleware.js";
import {
    getMyAquariumIdentity,
    updateMyAquariumIdentity,
    addAquariumShowcaseItem,
    deleteAquariumShowcaseItem,
    updateMySavedCollection,
    getPublicAquariumProfile,
    endorsePublicAquariumProfile,
    removeAquariumProfileEndorsement,
    getAquariumShowcaseModerationQueue,
    reviewAquariumShowcaseItem
} from "../controllers/customerIdentityController.js";

const router = express.Router();

// Public profile reads may also identify a signed-in, verified viewer for endorsement state.
router.get("/share/:token", optionalProtectCustomer, getPublicAquariumProfile);

// Admin-only moderation is intentionally mounted before customer authentication.
router.get("/admin/showcase", protectAdmin, getAquariumShowcaseModerationQueue);
router.patch(
    "/admin/showcase/:customerId/:showcaseId",
    protectAdmin,
    reviewAquariumShowcaseItem
);

// Community endorsements require an active, email-verified customer session.
router.post("/share/:token/helpful", protectCustomer, endorsePublicAquariumProfile);
router.delete("/share/:token/helpful", protectCustomer, removeAquariumProfileEndorsement);

// Personal identity and collection operations require an authenticated customer.
router.use(protectCustomer);
router.get("/me", getMyAquariumIdentity);
router.patch("/me", updateMyAquariumIdentity);
router.put("/collection", updateMySavedCollection);
router.post("/showcase", addAquariumShowcaseItem);
router.delete("/showcase/:showcaseId", deleteAquariumShowcaseItem);

export default router;
