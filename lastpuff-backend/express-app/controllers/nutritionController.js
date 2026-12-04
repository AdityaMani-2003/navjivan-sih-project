import NutritionLog from "../models/NutritionLog.js";
import User from "../models/User.js";
import { getUserDayStartUtc } from "../utils/date.js";

const recalculateTotals = (log) => {
  log.totalCalories = log.meals.reduce((acc, m) => acc + (m.calories || 0), 0);
  log.totalProtein = log.meals.reduce((acc, m) => acc + (m.protein || 0), 0);
  log.totalCarbs = log.meals.reduce((acc, m) => acc + (m.carbs || 0), 0);
  log.totalFat = log.meals.reduce((acc, m) => acc + (m.fat || 0), 0);
};

export const logMeal = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    const { name, calories, protein, carbs, fat, fiber, imageUrl, time, waterLitres, isAiEstimate } = req.body;

    const calNum = Number(calories || 0);
    if (calNum < 0 || calNum > 5000) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Calories must be between 0 and 5000 per meal" },
      });
    }

    let log = await NutritionLog.findOne({ userId, date: today });
    if (!log) {
      log = await NutritionLog.create({ userId, date: today, meals: [] });
    }

    if (name) {
      log.meals.push({
        name: name.slice(0, 100),
        calories: calNum,
        protein: Math.max(0, Number(protein || 0)),
        carbs: Math.max(0, Number(carbs || 0)),
        fat: Math.max(0, Number(fat || 0)),
        fiber: Math.max(0, Number(fiber || 0)),
        time: time || "lunch",
        imageUrl: imageUrl || "",
        isAiEstimate: Boolean(isAiEstimate),
      });

      recalculateTotals(log);
    }

    if (waterLitres !== undefined) {
      log.waterLitres = Math.max(0, Math.min(20, Number(waterLitres)));
    }

    await log.save();
    return res.status(201).json({ success: true, data: log });
  } catch (err) {
    next(err);
  }
};

export const updateMeal = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { mealId } = req.params;
    const { name, calories, protein, carbs, fat, fiber, time } = req.body;

    const log = await NutritionLog.findOne({ userId, "meals._id": mealId });
    if (!log) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Meal log not found" },
      });
    }

    const meal = log.meals.id(mealId);
    if (!meal) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Meal item not found" },
      });
    }

    if (name !== undefined) meal.name = name.slice(0, 100);
    if (calories !== undefined) meal.calories = Math.max(0, Math.min(5000, Number(calories)));
    if (protein !== undefined) meal.protein = Math.max(0, Number(protein));
    if (carbs !== undefined) meal.carbs = Math.max(0, Number(carbs));
    if (fat !== undefined) meal.fat = Math.max(0, Number(fat));
    if (fiber !== undefined) meal.fiber = Math.max(0, Number(fiber));
    if (time !== undefined) meal.time = time;

    recalculateTotals(log);
    await log.save();

    return res.status(200).json({ success: true, data: log });
  } catch (err) {
    next(err);
  }
};

export const deleteMeal = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { mealId } = req.params;

    const log = await NutritionLog.findOne({ userId, "meals._id": mealId });
    if (!log) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Meal log not found" },
      });
    }

    log.meals.pull(mealId);
    recalculateTotals(log);
    await log.save();

    return res.status(200).json({ success: true, data: log });
  } catch (err) {
    next(err);
  }
};

export const getToday = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    let log = await NutritionLog.findOne({ userId, date: today }).lean();
    if (!log) {
      log = {
        userId,
        date: today,
        meals: [],
        totalCalories: 0,
        totalProtein: 0,
        totalCarbs: 0,
        totalFat: 0,
        waterLitres: 0,
      };
    }

    return res.status(200).json({ success: true, data: log });
  } catch (err) {
    next(err);
  }
};

export const getHistory = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const days = parseInt(req.query.days ?? req.query.limit, 10) || 7;
    const user = await User.findById(userId).select("timezone").lean();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startUtc = getUserDayStartUtc(startDate, user?.timezone);

    const logs = await NutritionLog.find({
      userId,
      date: { $gte: startUtc },
    })
      .sort({ date: -1 })
      .lean();

    return res.status(200).json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const range = req.query.range || "7d";
    const days = range === "30d" ? 30 : (range === "90d" ? 90 : 7);

    const user = await User.findById(userId).select("timezone").lean();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startUtc = getUserDayStartUtc(startDate, user?.timezone);

    const logs = await NutritionLog.find({
      userId,
      date: { $gte: startUtc },
    })
      .sort({ date: 1 })
      .lean();

    const dailySeries = logs.map((l) => ({
      date: l.date,
      calories: l.totalCalories || 0,
      protein: l.totalProtein || 0,
      carbs: l.totalCarbs || 0,
      fat: l.totalFat || 0,
      waterLitres: l.waterLitres || 0,
      mealCount: (l.meals || []).length,
    }));

    const totalDays = dailySeries.length || 1;
    const avgCalories = Math.round(dailySeries.reduce((acc, d) => acc + d.calories, 0) / totalDays);
    const avgProtein = Math.round(dailySeries.reduce((acc, d) => acc + d.protein, 0) / totalDays);

    return res.status(200).json({
      success: true,
      data: {
        range,
        days: dailySeries,
        averages: {
          calories: avgCalories,
          protein: avgProtein,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

export default {
  logMeal,
  updateMeal,
  deleteMeal,
  getToday,
  getHistory,
  getSummary,
};
