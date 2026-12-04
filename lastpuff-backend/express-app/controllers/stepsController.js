import StepLog from "../models/StepLog.js";
import User from "../models/User.js";
import Progress from "../models/Progress.js";
import { getUserDayStartUtc } from "../utils/date.js";
import { PADYATRA_ROUTES } from "../config/padyatraRoutes.js";

const KM_PER_STEP = 0.0008; // 1250 steps = 1 km

export const syncSteps = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    const { steps, stepsDelta, stepsTotalToday, route = "dandi_march" } = req.body;

    // Support stepsDelta (preferred increment), steps (legacy increment/delta), or stepsTotalToday
    let delta = 0;
    if (stepsDelta !== undefined) {
      delta = Math.max(0, Number(stepsDelta));
    } else if (steps !== undefined) {
      delta = Math.max(0, Number(steps));
    }

    let log = await StepLog.findOne({ userId, date: today });
    if (!log) {
      log = new StepLog({
        userId,
        date: today,
        steps: 0,
        distanceKm: 0,
        padyatraRoute: route,
        padyatraKmProgress: 0,
        unlockedMilestones: [],
      });
    }

    if (stepsTotalToday !== undefined) {
      log.steps = Math.max(0, Number(stepsTotalToday));
    } else {
      // Accumulate increment
      log.steps += delta;
    }

    log.distanceKm = Math.round(log.steps * KM_PER_STEP * 100) / 100;
    log.padyatraRoute = route;
    log.padyatraKmProgress = log.distanceKm;

    // Calculate total historical km walked on this route across all days
    const otherLogs = await StepLog.find({
      userId,
      padyatraRoute: route,
      _id: { $ne: log._id },
    }).lean();

    const priorKm = otherLogs.reduce((acc, l) => acc + (l.distanceKm || 0), 0);
    const totalKm = Math.round((priorKm + log.distanceKm) * 100) / 100;

    // Check newly unlocked landmarks for this route
    const routeConfig = PADYATRA_ROUTES.find((r) => r.id === route) || PADYATRA_ROUTES[0];
    const prevUnlocked = new Set(log.unlockedMilestones || []);
    const newlyUnlocked = [];

    for (const lm of routeConfig.landmarks) {
      if (totalKm >= lm.distanceKm && !prevUnlocked.has(lm.id)) {
        newlyUnlocked.push(lm);
        if (!log.unlockedMilestones.includes(lm.id)) {
          log.unlockedMilestones.push(lm.id);
        }
      }
    }

    await log.save();

    // Mirror in today's Progress doc
    await Progress.findOneAndUpdate(
      { userId, date: today },
      { $set: { stepsCount: log.steps } },
      { upsert: true }
    );

    const routeProgress = Math.min(1, Math.round((totalKm / routeConfig.totalKm) * 1000) / 1000);

    return res.status(200).json({
      success: true,
      data: {
        stepsToday: log.steps,
        kmToday: log.distanceKm,
        totalKmWalked: totalKm,
        padyatraRoute: route,
        routeProgress,
        newMilestones: newlyUnlocked,
        milestoneReached: newlyUnlocked.length > 0 || totalKm >= 5,
      },
      stepsToday: log.steps,
      kmToday: log.distanceKm,
      totalKmWalked: totalKm,
      padyatraRoute: route,
      routeProgress,
      newMilestones: newlyUnlocked,
      milestoneReached: newlyUnlocked.length > 0 || totalKm >= 5,
    });
  } catch (err) {
    next(err);
  }
};

export const getPadyatraProgress = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    const routeId = req.query.route || "dandi_march";
    const routeConfig = PADYATRA_ROUTES.find((r) => r.id === routeId) || PADYATRA_ROUTES[0];

    const logs = await StepLog.find({ userId, padyatraRoute: routeId }).lean();
    const totalKm = Math.round(logs.reduce((acc, l) => acc + (l.distanceKm || 0), 0) * 100) / 100;

    const todayLog = logs.find((l) => l.date && new Date(l.date).getTime() === today.getTime());

    const progress = Math.min(1, Math.round((totalKm / routeConfig.totalKm) * 1000) / 1000);

    // Collect all unlocked milestones
    const unlockedSet = new Set();
    logs.forEach((l) => (l.unlockedMilestones || []).forEach((m) => unlockedSet.add(m)));
    routeConfig.landmarks.forEach((lm) => {
      if (totalKm >= lm.distanceKm) unlockedSet.add(lm.id);
    });

    const enrichedLandmarks = routeConfig.landmarks.map((lm) => ({
      ...lm,
      isUnlocked: unlockedSet.has(lm.id),
    }));

    const payload = {
      route: {
        ...routeConfig,
        landmarks: enrichedLandmarks,
      },
      routes: PADYATRA_ROUTES,
      totalKm,
      progress,
      stepsToday: todayLog?.steps || 0,
      kmToday: todayLog?.distanceKm || 0,
      unlockedCount: unlockedSet.size,
      totalLandmarks: routeConfig.landmarks.length,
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
  syncSteps,
  getPadyatraProgress,
};
