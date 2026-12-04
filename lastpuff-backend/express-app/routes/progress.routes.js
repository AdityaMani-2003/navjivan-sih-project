import express from "express";
import {
  getProgress,
  dailyCheckIn,
  logCraving,
  logCigarettes,
  getProgressStats,
  getCravingsCount,
  logMood,
  getMoodHistory,
} from "../controllers/progress.controller.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getProgress);
router.post("/checkin", dailyCheckIn);
router.post("/check-in", dailyCheckIn);
router.post("/log-craving", logCraving);
router.post("/craving", logCraving);
router.post("/log-cigarettes", logCigarettes);
router.post("/cigarettes", logCigarettes);
router.get("/stats", getProgressStats);
router.get("/cravings-count", getCravingsCount);
router.post("/mood", logMood);
router.get("/mood", getMoodHistory);

export default router;
