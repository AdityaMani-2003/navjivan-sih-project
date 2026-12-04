import Progress from "../models/Progress.js";
import CravingLog from "../models/CravingLog.js";
import CigaretteLog from "../models/CigaretteLog.js";
import User from "../models/User.js";
import SmokingProfile from "../models/SmokingProfile.js";
import Plan from "../models/Plan.js";
import { getUserDayStartUtc, getUserDateString } from "../utils/date.js";

export const getProgress = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const range = req.query.range || "7d";

    const days = range === "90d" ? 90 : range === "30d" ? 30 : 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startUtc = getUserDayStartUtc(startDate, user?.timezone);

    const records = await Progress.find({
      userId,
      date: { $gte: startUtc },
    })
      .sort({ date: 1 })
      .lean();

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
};

export const dailyCheckIn = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, error: "User not found" });

    const today = getUserDayStartUtc(new Date(), user.timezone);

    // Check streak logic using user's timezone day boundaries
    const lastCheckIn = user.lastCheckIn ? new Date(user.lastCheckIn) : null;
    let newStreak = user.streak || 0;

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (!lastCheckIn) {
      newStreak = 1;
    } else {
      const lastCheckDay = getUserDayStartUtc(lastCheckIn, user.timezone);

      if (lastCheckDay.getTime() === yesterday.getTime()) {
        newStreak += 1;
      } else if (lastCheckDay.getTime() === today.getTime()) {
        // already checked in today — maintain current streak
      } else {
        newStreak = 1; // streak reset
      }
    }

    const longest = Math.max(user.longestStreak || 0, newStreak);
    const xpBonus = 25;

    user.streak = newStreak;
    user.longestStreak = longest;
    user.lastCheckIn = new Date();
    user.xp = (user.xp || 0) + xpBonus;
    await user.save();

    await Progress.findOneAndUpdate(
      { userId, date: today },
      { $inc: { xpEarned: xpBonus } },
      { upsert: true }
    );

    res.json({
      success: true,
      data: {
        streak: newStreak,
        longestStreak: longest,
        xpEarned: xpBonus,
        message: "Daily check-in completed! +25 XP",
      },
    });
  } catch (err) {
    next(err);
  }
};

export const logCraving = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    const { triggerType, trigger, intensity, resisted, interventionUsed, durationMinutes, notes } = req.body;

    const log = await CravingLog.create({
      userId,
      timestamp: new Date(),
      triggerType: triggerType || trigger || "general",
      intensity: Math.max(1, Math.min(10, Number(intensity || 3))),
      resisted: Boolean(resisted !== false), // default resisted unless explicitly false
      interventionUsed: interventionUsed || "breathing_478",
      durationMinutes: Number(durationMinutes || 3),
      notes: notes || "",
    });

    const isResisted = Boolean(resisted !== false);
    const xpReward = isResisted ? 50 : 10;

    await Progress.findOneAndUpdate(
      { userId, date: today },
      {
        $inc: {
          cravingsLogged: 1,
          ...(isResisted ? { cravingsResisted: 1, xpEarned: xpReward } : { xpEarned: xpReward }),
        },
      },
      { upsert: true }
    );

    await User.findByIdAndUpdate(userId, {
      $inc: { xp: xpReward },
    });

    res.status(201).json({
      success: true,
      data: {
        log,
        xpAwarded: xpReward,
        message: isResisted
          ? "Incredible resilience! Craving defeated (+50 XP)"
          : "Craving logged. Awareness strengthens your recovery (+10 XP)",
      },
    });
  } catch (err) {
    next(err);
  }
};

export const logCigarettes = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const count = Math.max(1, Number(req.body.count || 1));
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);
    const dateStr = getUserDateString(new Date(), user?.timezone);

    const prog = await Progress.findOneAndUpdate(
      { userId, date: today },
      { $inc: { cigarettesSmoked: count } },
      { upsert: true, new: true }
    );

    await CigaretteLog.findOneAndUpdate(
      { userId, date: dateStr },
      { $inc: { count } },
      { upsert: true }
    );

    res.json({
      success: true,
      data: {
        cigarettesSmokedToday: prog.cigarettesSmoked,
      },
      cigarettesSmokedToday: prog.cigarettesSmoked,
    });
  } catch (err) {
    next(err);
  }
};

export const getCravingsCount = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    const [totalCount, todayProgress] = await Promise.all([
      CravingLog.countDocuments({ userId }),
      Progress.findOne({ userId, date: today }).lean(),
    ]);

    res.json({
      success: true,
      data: {
        total: totalCount,
        count: totalCount,
        todayCount: todayProgress?.cravingsLogged || 0,
        resistedCount: todayProgress?.cravingsResisted || 0,
      },
      count: totalCount,
    });
  } catch (err) {
    next(err);
  }
};

export const logMood = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { mood, note, moodNote } = req.body;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    const moodVal = Math.max(1, Math.min(5, Number(mood || 3)));
    const noteVal = (note || moodNote || "").slice(0, 500);

    const progress = await Progress.findOneAndUpdate(
      { userId, date: today },
      {
        $set: {
          mood: moodVal,
          moodNote: noteVal,
        },
      },
      { upsert: true, new: true }
    );

    res.json({
      success: true,
      data: {
        mood: progress.mood,
        moodNote: progress.moodNote,
        date: progress.date,
      },
      message: "Mood recorded for today",
    });
  } catch (err) {
    next(err);
  }
};

export const getMoodHistory = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const startUtc = getUserDayStartUtc(sevenDaysAgo, user?.timezone);

    const logs = await Progress.find({
      userId,
      date: { $gte: startUtc },
    })
      .sort({ date: 1 })
      .select("date mood moodNote")
      .lean();

    res.json({
      success: true,
      data: logs,
    });
  } catch (err) {
    next(err);
  }
};

export const getProgressStats = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).lean();
    if (!user) return res.status(404).json({ success: false, error: "User not found" });

    const isSmoker = user.userType !== "non-smoker";

    const plan = await Plan.findOne({ userId, status: "active" }).sort({ createdAt: -1 }).lean();
    const startRaw = plan?.startDate ? new Date(plan.startDate) : new Date(user.createdAt);
    const startDate = getUserDayStartUtc(startRaw, user.timezone);
    const todayStart = getUserDayStartUtc(new Date(), user.timezone);
    const diffDays = Math.max(0, Math.floor((todayStart.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));

    // Cost parameters
    const smokingProfile = isSmoker ? await SmokingProfile.findOne({ userId }).lean() : null;
    const dailySpend = smokingProfile?.dailySpend || user.pricePerPack || 200;
    const baselinePerDay = smokingProfile?.frequencyPerDay || user.cigarettesPerDay || 10;
    const costPerCig = baselinePerDay > 0 ? dailySpend / baselinePerDay : 10;

    // Fetch daily logs since start to compute honest cessation math
    const [logsSinceStart, cigLogs] = await Promise.all([
      Progress.find({ userId, date: { $gte: startDate } }).lean(),
      CigaretteLog.find({ userId }).lean(),
    ]);

    const smokedByDay = new Map();
    for (const l of logsSinceStart) {
      const key = getUserDateString(l.date, user.timezone);
      smokedByDay.set(key, (smokedByDay.get(key) || 0) + (l.cigarettesSmoked || 0));
    }
    for (const c of cigLogs) {
      if (c.date && !smokedByDay.has(c.date)) {
        smokedByDay.set(c.date, c.count || 0);
      }
    }

    let totalCigsAvoided = 0;
    let daysSmokeFree = 0;

    // Iterate over elapsed full days since plan start (day 0 shows 0 avoided until 1 day elapses or logs exist)
    for (let i = 0; i < diffDays; i++) {
      const d = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const key = getUserDateString(d, user.timezone);
      const smoked = smokedByDay.get(key) || 0;
      const avoided = Math.max(0, baselinePerDay - smoked);
      totalCigsAvoided += avoided;
      if (smoked === 0) {
        daysSmokeFree += 1;
      }
    }

    const moneySaved = Math.round(totalCigsAvoided * costPerCig);
    const hoursLifeGained = Math.round((totalCigsAvoided * 11) / 60);

    // 7-day craving activity
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const recentProgress = await Progress.find({
      userId,
      date: { $gte: sevenDaysAgo },
    })
      .sort({ date: 1 })
      .lean();

    const cravingsThisWeek = recentProgress.reduce((acc, p) => acc + (p.cravingsLogged || 0), 0);
    const resistedThisWeek = recentProgress.reduce((acc, p) => acc + (p.cravingsResisted || 0), 0);
    const totalStepsThisWeek = recentProgress.reduce((acc, p) => acc + (p.stepsCount || 0), 0);

    const payload = {
      daysSmokeFree,
      moneySaved,
      cigsAvoided: totalCigsAvoided,
      cigarettesAvoided: totalCigsAvoided,
      hoursLifeGained,
      streak: user.streak || 0,
      longestStreak: user.longestStreak || 0,
      xp: user.xp || 0,
      level: user.level || 1,
      cravingsThisWeek,
      resistedThisWeek,
      totalStepsThisWeek,
      planDurationDays: plan?.durationDays || 30,
      planType: plan?.planType || "gradual",
      planName: plan?.planName || "Navjivan Protocol",
      recentDays: recentProgress,
      formulaInputs: {
        baselinePerDay,
        dailySpend,
        daysSinceStart: diffDays,
        costPerCigarette: costPerCig,
      },
    };

    res.json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (err) {
    next(err);
  }
};

export default {
  getProgress,
  dailyCheckIn,
  logCraving,
  logCigarettes,
  getCravingsCount,
  logMood,
  getMoodHistory,
  getProgressStats,
};
