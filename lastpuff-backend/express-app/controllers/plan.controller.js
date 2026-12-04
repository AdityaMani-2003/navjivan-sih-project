import Plan from "../models/Plan.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { getUserDayStartUtc } from "../utils/date.js";
import { buildPlanTemplate } from "./recommendation.controller.js";

export const getCurrentPlan = async (req, res, next) => {
  try {
    let plan = await Plan.findOne({ userId: req.user._id, status: "active" })
      .sort({ createdAt: -1 })
      .lean();

    if (!plan) {
      // Fallback: search for any plan
      plan = await Plan.findOne({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    }

    res.json({
      success: true,
      data: plan,
    });
  } catch (err) {
    next(err);
  }
};

export const updatePlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { planType, planName } = req.body;

    const existing = await Plan.findOne({ _id: id, userId: req.user._id });
    if (!existing) {
      return res.status(404).json({ success: false, error: "Plan not found" });
    }

    const effectiveType = planType || existing.planType;
    const template = buildPlanTemplate(effectiveType, existing.userType);

    existing.planType = effectiveType;
    existing.planName = planName || template.planName;
    existing.goals = template.goals;
    existing.weeklyStructure = template.weeklyStructure;
    existing.version = (existing.version || 1) + 1;
    await existing.save();

    // Refresh today's pending tasks to match the newly selected plan
    const user = await User.findById(req.user._id).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);
    await Task.deleteMany({ userId: req.user._id, date: today, status: "pending" });

    const tasksToInsert = template.weeklyStructure[0].tasks.map((t) => ({
      userId: req.user._id,
      planId: existing._id,
      date: today,
      title: t.title,
      description: `Selected for ${existing.planName}`,
      category: t.category,
      duration: t.duration,
      xpReward: t.xpReward,
      status: "pending",
    }));
    await Task.insertMany(tasksToInsert);

    res.json({ success: true, data: existing });
  } catch (err) {
    next(err);
  }
};

export const getPlanHistory = async (req, res, next) => {
  try {
    const plans = await Plan.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
};

export default {
  getCurrentPlan,
  updatePlan,
  getPlanHistory,
};
