import express from "express";
import {
  logMeal,
  updateMeal,
  deleteMeal,
  getToday,
  getHistory,
  getSummary,
} from "../controllers/nutritionController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/log", logMeal);
router.get("/today", getToday);
router.get("/history", getHistory);
router.get("/summary", getSummary);
router.put("/meals/:mealId", updateMeal);
router.delete("/meals/:mealId", deleteMeal);

export default router;
