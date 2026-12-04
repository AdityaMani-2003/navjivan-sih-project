import User from "../models/User.js";
import SmokingProfile from "../models/SmokingProfile.js";
import FitnessProfile from "../models/FitnessProfile.js";
import Plan from "../models/Plan.js";
import Task from "../models/Task.js";
import { getUserDayStartUtc } from "../utils/date.js";
import {
  recommendSmokingPlan,
  recommendFitnessPlan,
} from "../services/recommendationEngine.js";

export function buildPlanTemplate(planType, userType) {
  const isSmoker = userType !== "non-smoker";

  const PLAN_NAMES = {
    cold_turkey: "Navjivan Cold Turkey Freedom Protocol",
    gradual_reduction: "Navjivan Gradual Reduction Journey",
    basic: "Navjivan Foundational Wellness Path",
    intermediate: "Navjivan Core Fitness Progression",
    advanced: "Navjivan Athletic Conditioning",
  };

  const planName = PLAN_NAMES[planType] || (isSmoker ? PLAN_NAMES.gradual_reduction : PLAN_NAMES.basic);

  if (isSmoker) {
    const isCold = planType === "cold_turkey";
    return {
      planName,
      goals: [
        {
          id: "g1",
          title: isCold ? "Achieve 24 Hours Smoke-Free" : "Cut Daily Tobacco by 25%",
          type: "milestone",
          deadline: 7,
        },
        {
          id: "g2",
          title: isCold ? "Complete 7 Days Consecutive Clean" : "Reach 50% Reduction by Week 2",
          type: "milestone",
          deadline: 14,
        },
      ],
      weeklyStructure: [
        {
          week: 1,
          theme: isCold ? "Clean Break & Withdrawal Mastery" : "Trigger Mapping & Baseline Step-Down",
          focus: isCold
            ? "Immediate abstinence, hydration & 4-7-8 craving shields"
            : "Delay first cigarette by 30 mins & log every trigger",
          tasks: [
            {
              title: "Morning 4-7-8 Breathing (5 min)",
              category: "mindfulness",
              duration: 5,
              xpReward: 25,
            },
            {
              title: "Drink 2 glasses of cold water on waking",
              category: "nutrition",
              duration: 2,
              xpReward: 15,
            },
            {
              title: isCold
                ? "Complete 1 SOS Shield check-in today"
                : "Delay afternoon chai cigarette by 20 mins",
              category: "cessation",
              duration: 5,
              xpReward: 30,
            },
          ],
        },
        {
          week: 2,
          theme: "Impulse Delay & Dopamine Reset",
          focus: "Replace automatic smoking cues with movement and breathwork",
          tasks: [
            { title: "10-minute brisk walk after lunch", category: "fitness", duration: 10, xpReward: 25 },
            { title: "Practice 4-7-8 breathing before evening urge", category: "mindfulness", duration: 5, xpReward: 20 },
            { title: "Review money saved milestone", category: "cessation", duration: 2, xpReward: 15 },
          ],
        },
        {
          week: 3,
          theme: "Social & Stress Resilience",
          focus: "Navigate high-risk geofenced hotspots safely",
          tasks: [
            { title: "Check Geofencing Radar before commute", category: "cessation", duration: 2, xpReward: 20 },
            { title: "15-minute cardio or Padyatra walk", category: "fitness", duration: 15, xpReward: 30 },
            { title: "Share a progress win in Community", category: "community", duration: 3, xpReward: 15 },
          ],
        },
        {
          week: 4,
          theme: "Permanent Smoke-Free Identity",
          focus: "Lock in lifelong smoke-free habits",
          tasks: [
            { title: "Morning breathwork & hydration ritual", category: "mindfulness", duration: 5, xpReward: 25 },
            { title: "Log daily mood & energy check-in", category: "mindfulness", duration: 2, xpReward: 15 },
            { title: "Encourage a peer in FitSquad", category: "community", duration: 5, xpReward: 25 },
          ],
        },
      ],
    };
  }

  // Non-smoker / Fitness tiers: basic, intermediate, advanced
  const isAdvanced = planType === "advanced";
  const isInter = planType === "intermediate";
  const stepTarget = isAdvanced ? "10,000" : isInter ? "7,500" : "4,500";
  const workoutMins = isAdvanced ? 40 : isInter ? 25 : 15;

  return {
    planName,
    goals: [
      {
        id: "f1",
        title: `Complete 3 ${planType} workouts in Week 1`,
        type: "milestone",
        deadline: 7,
      },
      {
        id: "f2",
        title: isAdvanced ? "Walk 70,000 Padyatra steps" : isInter ? "Walk 50,000 Padyatra steps" : "Walk 30,000 Padyatra steps",
        type: "milestone",
        deadline: 14,
      },
    ],
    weeklyStructure: [
      {
        week: 1,
        theme: isAdvanced ? "Peak Power & VO2 Conditioning" : isInter ? "Functional Strength & Stamina" : "Foundational Mobility & Habits",
        focus: isAdvanced
          ? "High-output sport drills, macro timing, and Padyatra endurance"
          : isInter
          ? "Progressive resistance, core stability, and protein consistency"
          : "Joint mobility, hydration rhythm, and daily walking volume",
        tasks: [
          {
            title: `${workoutMins}-minute ${isAdvanced ? "Athletic Conditioning" : isInter ? "Core & Strength" : "Mobility"} Session`,
            category: "fitness",
            duration: workoutMins,
            xpReward: 30,
          },
          {
            title: "Log 2.5 Litres water & balanced Indian meal",
            category: "nutrition",
            duration: 5,
            xpReward: 20,
          },
          {
            title: `Walk ${stepTarget} Padyatra steps today`,
            category: "padyatra",
            duration: 30,
            xpReward: 35,
          },
        ],
      },
      {
        week: 2,
        theme: "Progressive Overload & Recovery",
        focus: "Increase daily aerobic capacity and clean protein intake",
        tasks: [
          { title: `${workoutMins + 5}-min Sport Trainer drill`, category: "fitness", duration: workoutMins + 5, xpReward: 35 },
          { title: "Log all meals in Diet Nutrients tracker", category: "nutrition", duration: 5, xpReward: 20 },
          { title: `Reach ${stepTarget} steps on Heritage Trail`, category: "padyatra", duration: 30, xpReward: 35 },
        ],
      },
      {
        week: 3,
        theme: "Endurance & Community Accountability",
        focus: "Sustain momentum with FitSquad challenges",
        tasks: [
          { title: "Complete Zone-2 stamina workout", category: "fitness", duration: workoutMins, xpReward: 30 },
          { title: "Hydrate 3.0L & post meal check-in", category: "nutrition", duration: 3, xpReward: 20 },
          { title: "Check in with FitSquad community", category: "community", duration: 5, xpReward: 20 },
        ],
      },
      {
        week: 4,
        theme: "Peak Conditioning & Lifestyle Lock-In",
        focus: "Benchmark endurance gains and set next-month targets",
        tasks: [
          { title: "Full-body benchmark workout", category: "fitness", duration: workoutMins + 10, xpReward: 35 },
          { title: "Hit daily protein & hydration target", category: "nutrition", duration: 5, xpReward: 20 },
          { title: "Advance next Padyatra landmark", category: "padyatra", duration: 30, xpReward: 35 },
        ],
      },
    ],
  };
}

export const generateRecommendation = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const userType = user.userType || "smoker";
    let recommendationResult;

    if (userType === "smoker") {
      const profile = (await SmokingProfile.findOne({ userId })) || {
        frequencyPerDay: 10,
        timeToFirstUse: "6_to_30_min",
        nightUse: false,
        cravingIntensity: 3,
        cravingResistance: 3,
        motivationScore: 8,
        confidenceScore: 7,
        previousQuitAttempts: 1,
        longestSmokeFreePeriod: "1_to_7_days",
        relapseReasons: ["stress"],
        socialSupport: "yes",
        triggers: ["stress", "after_meals"],
        quitTimeline: "immediately",
      };

      recommendationResult = recommendSmokingPlan(profile);
    } else {
      const profile = (await FitnessProfile.findOne({ userId })) || {
        fitnessLevel: "beginner",
        activityFrequency: "1-2",
        activityDurationMinutes: 30,
        primaryGoal: "improve_fitness",
        availableExerciseMinutes: 30,
        hasSafetyRisk: false,
        bmi: 22,
        stressLevel: "moderate",
        sleepQuality: "good",
      };

      recommendationResult = recommendFitnessPlan(profile);
    }

    // Determine plan properties
    const planType =
      userType === "smoker"
        ? recommendationResult.plan
        : recommendationResult.level;

    const template = buildPlanTemplate(planType, userType);

    // Deactivate previous active plans
    await Plan.updateMany({ userId, status: "active" }, { status: "abandoned" });

    // Create the active Plan document in MongoDB
    const plan = await Plan.create({
      userId,
      planType,
      userType,
      status: "active",
      startDate: new Date(),
      durationDays: 30,
      planName: template.planName,
      planDescription: recommendationResult.explanation,
      goals: template.goals,
      weeklyStructure: template.weeklyStructure,
      recommendationReasonCodes: recommendationResult.reasonCodes || [],
      recommendationExplanation: recommendationResult.explanation,
    });

    // Seed today's tasks in Task model using user's timezone
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    await Task.deleteMany({ userId, date: today });

    const tasksToInsert = template.weeklyStructure[0].tasks.map((t) => ({
      userId,
      planId: plan._id,
      date: today,
      title: t.title,
      description: `Recommended for ${template.planName}`,
      category: t.category,
      duration: t.duration,
      xpReward: t.xpReward,
      status: "pending",
    }));

    await Task.insertMany(tasksToInsert);

    res.json({
      success: true,
      data: {
        plan,
        planType,
        planName: template.planName,
        reasonCodes: recommendationResult.reasonCodes,
        explanation: recommendationResult.explanation,
        scores: recommendationResult.scores,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getCurrentRecommendation = async (req, res, next) => {
  try {
    const plan = await Plan.findOne({ userId: req.user._id, status: "active" })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      data: plan,
    });
  } catch (err) {
    next(err);
  }
};

export default {
  generateRecommendation,
  getCurrentRecommendation,
};
