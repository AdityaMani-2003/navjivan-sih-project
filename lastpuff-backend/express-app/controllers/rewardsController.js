import User from "../models/User.js";
import Reward from "../models/Reward.js";
import CravingLog from "../models/CravingLog.js";
import Post from "../models/post.model.js";
import StepLog from "../models/StepLog.js";
import NutritionLog from "../models/NutritionLog.js";
import ChatMessage from "../models/ChatMessage.js";

// XP thresholds for each level
export const LEVEL_THRESHOLDS = [
  { level: 1, name: "Smoke-Free Warrior", minXP: 0 },
  { level: 2, name: "Iron Will", minXP: 500 },
  { level: 3, name: "Health Champion", minXP: 2000 },
  { level: 4, name: "Quit Legend", minXP: 5000 },
  { level: 5, name: "Navjivan Ambassador", minXP: 15000 },
];

export const XP_ACTION_TABLE = {
  task_completed: { xp: 25, capDaily: 200 },
  daily_checkin: { xp: 25, capDaily: 25 },
  craving_resisted: { xp: 50, capDaily: 250 },
  breathing_session: { xp: 20, capDaily: 100 },
  game_completed: { xp: 15, capDaily: 60 },
  distraction_game: { xp: 15, capDaily: 60 },
  workout_completed: { xp: 30, capDaily: 120 },
  mood_logged: { xp: 15, capDaily: 15 },
  meal_logged: { xp: 10, capDaily: 30 },
  post_created: { xp: 10, capDaily: 10 },
  goal_completed: { xp: 50, capDaily: 150 },
  steps_synced: { xp: 10, capDaily: 100 },
};

// Achievement definitions
export const ACHIEVEMENTS = [
  { id: "first_dawn", name: "First Dawn", icon: "🌅", description: "24 hours smoke-free", condition: "streak >= 1" },
  { id: "week_warrior", name: "Week Warrior", icon: "🔥", description: "7-day streak", condition: "streak >= 7" },
  { id: "money_saver", name: "Money Saver", icon: "💰", description: "₹1000 saved", condition: "savings >= 1000" },
  { id: "clean_lungs", name: "Clean Lungs", icon: "🫁", description: "2 weeks clean", condition: "streak >= 14" },
  { id: "community_voice", name: "Community Voice", icon: "👥", description: "First community post", condition: "posts >= 1" },
  { id: "crisis_conqueror", name: "Crisis Conqueror", icon: "🆘", description: "Resisted 10 cravings", condition: "cravingsResisted >= 10" },
  { id: "month_master", name: "Month Master", icon: "📅", description: "30-day streak", condition: "streak >= 30" },
  { id: "century_club", name: "Century Club", icon: "💯", description: "100-day streak", condition: "streak >= 100" },
  { id: "game_player", name: "Game Player", icon: "🎮", description: "Completed 5 distraction games", condition: "games >= 5" },
  { id: "breathing_master", name: "Breathing Master", icon: "🧘", description: "10 breathing exercises", condition: "breathing >= 10" },
  { id: "fitness_starter", name: "Fitness Starter", icon: "🏋️", description: "First workout completed", condition: "workouts >= 1" },
  { id: "step_counter", name: "Step Counter", icon: "👟", description: "10,000 steps in one day", condition: "dailySteps >= 10000" },
  { id: "padyatra_begin", name: "Padyatra Begin", icon: "🚶", description: "Started a Padyatra route", condition: "padyatraStarted" },
  { id: "meal_tracker", name: "Meal Tracker", icon: "🥗", description: "Logged 10 meals", condition: "meals >= 10" },
  { id: "ai_friend", name: "AI Friend", icon: "🤖", description: "10 chatbot conversations", condition: "chats >= 10" },
];

// Rewards store items (Swadeshi Wellness Partners & Cosmetics)
export const STORE_ITEMS = [
  { id: "avatar_frame", name: "Gold Warrior Avatar Frame", xpCost: 500, category: "cosmetic", description: "A golden badge frame for your profile avatar" },
  { id: "khadi_coupon", name: "Khadi Naturals Coupon", xpCost: 1200, category: "partner", description: "20% off on Khadi India herbal wellness range" },
  { id: "amul_coupon", name: "Amul Protein Discount", xpCost: 1500, category: "partner", description: "₹50 off on Amul Protein & Lactose-Free range" },
  { id: "yoga_bars_coupon", name: "Yoga Bars Clean Pack", xpCost: 1800, category: "partner", description: "₹150 off on Yoga Bars protein & muesli" },
  { id: "cult_pass", name: "Cult.fit 7-Day Pass", xpCost: 2200, category: "fitness", description: "7-day trial pass at Cult.fit centers" },
  { id: "boat_fitness", name: "boAt Activity Band Perk", xpCost: 3500, category: "fitness", description: "₹500 off on boAt fitness wearables" },
];

export function calculateLevel(xp) {
  let currentLevel = LEVEL_THRESHOLDS[0];
  for (const threshold of LEVEL_THRESHOLDS) {
    if (xp >= threshold.minXP) currentLevel = threshold;
  }
  return currentLevel;
}

// GET /api/v1/rewards/xp
export const getXP = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const user = await User.findById(userId).lean();
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "USER_NOT_FOUND", message: "User not found" },
      });
    }

    const levelInfo = calculateLevel(user.xp || 0);
    const nextLevel = LEVEL_THRESHOLDS.find((t) => t.minXP > (user.xp || 0));

    const payload = {
      xp: user.xp || 0,
      level: levelInfo.level,
      levelName: levelInfo.name,
      nextLevel: nextLevel || null,
      xpToNext: nextLevel ? nextLevel.minXP - (user.xp || 0) : 0,
    };

    return res.status(200).json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/rewards/earn & /earn-xp
export const earnXP = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const { action, xp, amount, source, description } = req.body;

    let xpAmount = 0;
    const actionDef = XP_ACTION_TABLE[action];
    if (actionDef) {
      xpAmount = actionDef.xp;
    } else {
      // Fallback to requested xp capped at 50 to prevent client tampering
      const requested = parseInt(xp ?? amount, 10) || 0;
      xpAmount = Math.min(Math.max(0, requested), 50);
    }

    if (xpAmount <= 0) {
      return res.status(422).json({
        success: false,
        error: { code: "INVALID_XP", message: "Invalid XP award amount or action" },
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "USER_NOT_FOUND", message: "User not found" },
      });
    }

    const prevLevel = user.level || 1;
    user.xp = (user.xp || 0) + xpAmount;
    const newLevel = calculateLevel(user.xp);
    const leveledUp = newLevel.level > prevLevel;
    user.level = newLevel.level;

    await user.save();

    await Reward.create({
      userId,
      xpEarned: xpAmount,
      source: action || source || "general",
      description: description || `XP earned for ${action || "activity"}`,
    });

    const payload = {
      xpEarned: xpAmount,
      totalXP: user.xp,
      level: newLevel.level,
      levelName: newLevel.name,
      leveledUp,
    };

    return res.status(200).json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/rewards/achievements
export const getAchievements = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "USER_NOT_FOUND", message: "User not found" },
      });
    }

    const [cravingsResisted, postsCount, stepLogs, nutritionLogs, chatsCount, gameRewards, breathingRewards, workoutRewards] =
      await Promise.all([
        CravingLog.countDocuments({ userId, resisted: true }),
        Post.countDocuments({ author: userId }),
        StepLog.find({ userId }).lean(),
        NutritionLog.find({ userId }).lean(),
        ChatMessage.countDocuments({ userId, role: "user" }),
        Reward.countDocuments({ userId, source: { $in: ["game_completed", "distraction_game"] } }),
        Reward.countDocuments({ userId, source: "breathing_session" }),
        Reward.countDocuments({ userId, source: "workout_completed" }),
      ]);

    const maxDailySteps = stepLogs.reduce((m, l) => Math.max(m, l.steps || 0), 0);
    const totalMeals = nutritionLogs.reduce((acc, l) => acc + (l.meals?.length || 0), 0);
    const streak = user.streak || 0;

    const conditionMet = {
      first_dawn: streak >= 1,
      week_warrior: streak >= 7,
      money_saver: (user.xp || 0) >= 500,
      clean_lungs: streak >= 14,
      community_voice: postsCount >= 1,
      crisis_conqueror: cravingsResisted >= 10,
      month_master: streak >= 30,
      century_club: streak >= 100,
      game_player: gameRewards >= 5,
      breathing_master: breathingRewards >= 10,
      fitness_starter: workoutRewards >= 1,
      step_counter: maxDailySteps >= 10000,
      padyatra_begin: stepLogs.length > 0,
      meal_tracker: totalMeals >= 10,
      ai_friend: chatsCount >= 10,
    };

    const existingIds = new Set((user.achievements || []).map((a) => a.id));
    let added = false;
    for (const a of ACHIEVEMENTS) {
      if (conditionMet[a.id] && !existingIds.has(a.id)) {
        user.achievements.push({ id: a.id, unlockedAt: new Date() });
        existingIds.add(a.id);
        added = true;
      }
    }
    if (added) {
      await user.save();
    }

    const allAchievements = ACHIEVEMENTS.map((a) => ({
      ...a,
      unlocked: existingIds.has(a.id),
      unlockedAt: user.achievements?.find((ua) => ua.id === a.id)?.unlockedAt || null,
    }));

    const payload = {
      achievements: allAchievements,
      totalUnlocked: existingIds.size,
      total: ACHIEVEMENTS.length,
    };

    return res.status(200).json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/rewards/store
export const getStore = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const user = await User.findById(userId).lean();

    const items = STORE_ITEMS.map((item) => ({
      ...item,
      affordable: (user?.xp || 0) >= item.xpCost,
    }));

    const payload = {
      items,
      userXP: user?.xp || 0,
    };

    return res.status(200).json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/rewards/redeem
export const redeemReward = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const itemId = req.body?.itemId || req.params?.id || req.body?.id;

    const item = STORE_ITEMS.find((i) => i.id === itemId);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: { code: "ITEM_NOT_FOUND", message: "Store item not found" },
      });
    }

    // Atomic decrement using findOneAndUpdate with $gte guard to prevent race conditions
    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, xp: { $gte: item.xpCost } },
      { $inc: { xp: -item.xpCost } },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({
        success: false,
        error: { code: "INSUFFICIENT_XP", message: "Insufficient XP to redeem this reward" },
        message: "Insufficient XP",
      });
    }

    const couponCode = `LP-${itemId.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

    // Record reward redemption
    await Reward.create({
      userId,
      xpEarned: -item.xpCost,
      source: "store_redemption",
      description: `Redeemed ${item.name}`,
    });

    const payload = {
      message: `Redeemed: ${item.name}`,
      remainingXP: updatedUser.xp,
      couponCode,
      item,
    };

    return res.status(200).json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (err) {
    next(err);
  }
};

export default {
  LEVEL_THRESHOLDS,
  XP_ACTION_TABLE,
  ACHIEVEMENTS,
  STORE_ITEMS,
  calculateLevel,
  getXP,
  earnXP,
  getAchievements,
  getStore,
  redeemReward,
};
