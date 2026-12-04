import express from "express";
import { syncSteps, getPadyatraProgress } from "../controllers/stepsController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/sync", syncSteps);
router.get("/padyatra", getPadyatraProgress);

export default router;
