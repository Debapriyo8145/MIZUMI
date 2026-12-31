import express from "express";
import { protectCustomer } from "../middleware/customerAuthMiddleware.js";
import {
    getMyAquariumIdentity,
    updateMyAquariumIdentity,
    addAquariumShowcaseItem,
    deleteAquariumShowcaseItem,
    updateMySavedCollection,
    getPublicAquariumProfile
} from "../controllers/customerIdentityController.js";

const router = express.Router();

// Public route returns only fields intentionally shared by the customer.
router.get("/share/:token", getPublicAquariumProfile);

// All personal identity and collection operations require an authenticated customer.
router.use(protectCustomer);
router.get("/me", getMyAquariumIdentity);
router.patch("/me", updateMyAquariumIdentity);
router.put("/collection", updateMySavedCollection);
router.post("/showcase", addAquariumShowcaseItem);
router.delete("/showcase/:showcaseId", deleteAquariumShowcaseItem);

export default router;
