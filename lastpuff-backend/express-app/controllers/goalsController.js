import Goal from "../models/Goal.js";

const VALID_CATEGORIES = new Set([
  "quit",
  "recovery",
  "fitness",
  "nutrition",
  "mental",
  "health",
  "endurance",
  "mindset",
  "custom",
]);

function normalizeCategory(cat) {
  const lower = String(cat || "custom").toLowerCase().trim();
  return VALID_CATEGORIES.has(lower) ? lower : "custom";
}

function serializeGoal(doc) {
  const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  return {
    ...obj,
    isCompleted: obj.status === "completed",
  };
}

// POST /api/v1/goals
export const createGoal = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const { title, description, targetValue, unit, dueDate, category, aiSuggested } = req.body;

    if (!title || !targetValue) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "title and targetValue are required" },
        message: "title and targetValue are required",
      });
    }

    const goal = await Goal.create({
      userId,
      title: String(title).trim().slice(0, 200),
      description: String(description || "").trim().slice(0, 500),
      targetValue: Math.max(1, Number(targetValue)),
      unit: String(unit || "").trim().slice(0, 30),
      dueDate: dueDate || null,
      category: normalizeCategory(category),
      aiSuggested: Boolean(aiSuggested),
    });

    const serialized = serializeGoal(goal);
    return res.status(201).json({ success: true, data: serialized, goal: serialized });
  } catch (err) {
    console.error("Create goal error:", err);
    return res.status(500).json({ success: false, message: "Server error creating goal" });
  }
};

// GET /api/v1/goals?status=active
export const getMyGoals = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const status = req.query.status; // "active", "completed", "abandoned" or undefined for all

    const filter = { userId };
    if (status) filter.status = status;

    const goals = await Goal.find(filter).sort({ createdAt: -1 }).lean();
    const serialized = goals.map(serializeGoal);

    return res.status(200).json({ success: true, data: serialized, goals: serialized });
  } catch (err) {
    console.error("Get goals error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// PUT/PATCH /api/v1/goals/:id
export const updateGoal = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const goal = await Goal.findOne({ _id: id, userId });
    if (!goal) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Goal not found" },
        message: "Goal not found",
      });
    }

    const { currentValue, status, isCompleted, title, targetValue, dueDate, aiCommentary } = req.body;

    if (currentValue !== undefined) goal.currentValue = Math.max(0, Number(currentValue));
    if (status !== undefined) goal.status = status;
    if (isCompleted !== undefined) {
      goal.status = isCompleted ? "completed" : "active";
      if (isCompleted && goal.currentValue < goal.targetValue) {
        goal.currentValue = goal.targetValue;
      }
    }
    if (title !== undefined) goal.title = String(title).trim();
    if (targetValue !== undefined) goal.targetValue = Math.max(1, Number(targetValue));
    if (dueDate !== undefined) goal.dueDate = dueDate;
    if (aiCommentary !== undefined) goal.aiCommentary = aiCommentary;

    // Auto-complete if currentValue >= targetValue
    if (goal.currentValue >= goal.targetValue && goal.status === "active" && isCompleted !== false) {
      goal.status = "completed";
    }

    await goal.save();
    const serialized = serializeGoal(goal);
    return res.status(200).json({ success: true, data: serialized, goal: serialized });
  } catch (err) {
    console.error("Update goal error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/goals/agent (Agentic AI Goal Synthesizer)
export const runGoalsAgent = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    let user = null;
    try {
      if (userId && String(userId).length === 24) {
        user = await import("../models/User.js").then((m) => m.default.findById(userId));
      }
    } catch (_e) {}

    if (!user) {
      user = {
        _id: userId || "660000000000000000000001",
        userType: req.user?.userType || "smoker",
        streak: 4,
        smokerProfile: { cigarettesPerDay: 10 },
        fitnessProfile: { sport: "Fitness", goal: "Wellness" },
      };
    }

    const isNonSmoker = user.userType === "non-smoker";
    const { generateJSON } = await import("../services/aiService.js");

    const prompt = isNonSmoker
      ? `You are an autonomous AI athletic coach for an athlete focusing on ${user.fitnessProfile?.sport || "Fitness"} with goal ${user.fitnessProfile?.goal || "Wellness"}.
Generate 3 actionable daily goals for today.
Return JSON: {
  "analysis": "2 sentence coaching evaluation of athlete progress",
  "goals": [
    { "title": "...", "description": "...", "targetValue": N, "unit": "steps|mins|reps|g", "category": "Fitness|Nutrition|Mindset" }
  ]
}`
      : `You are an autonomous smoking cessation coach for a user on day ${user.streak || 0} of quitting. Cigs/day: ${user.smokerProfile?.cigarettesPerDay || 10}.
Generate 3 actionable daily recovery goals for today.
Return JSON: {
  "analysis": "2 sentence encouraging evaluation of recovery status",
  "goals": [
    { "title": "...", "description": "...", "targetValue": N, "unit": "cigs|mins|glasses|steps", "category": "Recovery|Health|Mindset" }
  ]
}`;

    const fallback = isNonSmoker
      ? {
          analysis: "Your consistency is building exceptional athletic momentum. Focus on explosive power and clean recovery today!",
          goals: [
            { title: "Complete 25-Min Agility & Core Split", description: "High-intensity sport conditioning", targetValue: 25, unit: "mins", category: "Fitness" },
            { title: "Walk 7,500 Steps on Heritage Trail", description: "Active recovery and endurance builder", targetValue: 7500, unit: "steps", category: "Fitness" },
            { title: "Log 65g Clean Protein & 3L Water", description: "Optimal muscle protein synthesis", targetValue: 3, unit: "L", category: "Nutrition" },
          ],
        }
      : {
          analysis: "Your lung capacity and blood oxygenation are actively recovering. Every craving you defeat builds mental armor!",
          goals: [
            { title: "Resist All Post-Meal Cravings", description: "Use 4-7-8 breathing when urge strikes", targetValue: 3, unit: "cravings", category: "Recovery" },
            { title: "Avoid 8 Cigarettes (Save ₹160)", description: "Keep your daily stepdown streak intact", targetValue: 8, unit: "cigs", category: "Recovery" },
            { title: "Walk 5,000 Detox Steps", description: "Stimulate cilia regeneration and endorphins", targetValue: 5000, unit: "steps", category: "Health" },
          ],
        };

    const result = await generateJSON(prompt, { fallback });
    
    // Save AI generated goals to DB (safely)
    const createdGoals = [];
    if (result.goals && Array.isArray(result.goals)) {
      for (const g of result.goals) {
        try {
          const doc = await Goal.create({
            userId,
            title: g.title,
            description: g.description || "",
            targetValue: Math.max(1, Number(g.targetValue || 1)),
            currentValue: 0,
            unit: g.unit || "session",
            category: normalizeCategory(g.category),
            aiSuggested: true,
            aiCommentary: result.analysis,
          });
          createdGoals.push(serializeGoal(doc));
        } catch (_dbErr) {
          createdGoals.push({
            _id: `ai_goal_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            title: g.title,
            description: g.description || "",
            targetValue: g.targetValue || 1,
            currentValue: 0,
            unit: g.unit || "",
            category: g.category || "General",
            aiSuggested: true,
            isCompleted: false,
          });
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        analysis: result.analysis,
        summary: result.analysis,
        goals: createdGoals.length > 0 ? createdGoals : result.goals,
      },
      analysis: result.analysis,
      summary: result.analysis,
      goals: createdGoals.length > 0 ? createdGoals : result.goals,
    });
  } catch (err) {
    console.error("Run goals agent error:", err);
    return res.status(500).json({ success: false, message: "Server error running goals agent" });
  }
};

// DELETE /api/goals/:id
export const deleteGoal = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const result = await Goal.deleteOne({ _id: id, userId });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: "Goal not found" });
    }

    return res.status(200).json({ success: true, message: "Goal deleted" });
  } catch (err) {
    console.error("Delete goal error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
