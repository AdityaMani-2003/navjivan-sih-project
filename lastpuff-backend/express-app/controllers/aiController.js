/**
 * AI Controller — All /api/v1/ai/* endpoints
 */

import NodeCache from "node-cache";
import User from "../models/User.js";
import ChatMessage from "../models/ChatMessage.js";
import { generateText, generateJSON, analyzeImage, checkRateLimit } from "../services/aiService.js";

const tipCache = new NodeCache({ stdTTL: 86400 }); // 24-hour cache per user/day

// Helper to resolve real or demo user gracefully
async function resolveUser(req) {
  const userId = req.user?.id || req.user?._id;
  let user = null;
  try {
    if (userId && String(userId).length === 24) {
      user = await User.findById(userId);
    }
  } catch (_e) {}

  if (!user) {
    user = {
      _id: userId || "660000000000000000000001",
      name: req.user?.name || "Aditya (Pioneer)",
      userType: req.user?.userType || (req.body?.userType) || "smoker",
      streak: 4,
      xp: 520,
      level: 2,
      cigarettesPerDay: req.body?.cigarettesPerDay || 12,
      smokingYears: req.body?.smokingYears || 4,
      smokerProfile: {
        cigarettesPerDay: req.body?.cigarettesPerDay || 12,
        yearsSmoking: req.body?.smokingYears || 4,
        triggers: req.body?.triggers || ["Morning Chai ☕", "Work Stress 💻", "After Meals 🍽️"],
        quitStrategy: "gradual",
        costPerPack: 360,
      },
      fitnessProfile: {
        goal: req.body?.goal || "Endurance & Vitality",
        level: req.body?.level || "intermediate",
        sport: req.body?.sport || "Cricket",
        daysPerWeek: req.body?.daysPerWeek || 4,
      },
    };
  }
  return user;
}

// ─── POST /api/ai/quit-plan-suggest ────────────────────────
export const suggestQuitPlan = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;

    const { allowed, remaining } = checkRateLimit(userId);
    if (!allowed) return res.status(429).json({ success: false, message: "Rate limit exceeded. Try again later." });

    const cigsPerDay = user.smokerProfile?.cigarettesPerDay || user.cigarettesPerDay || 10;
    const years = user.smokerProfile?.yearsSmoking || user.smokingYears || 1;
    const triggers = user.smokerProfile?.triggers?.join(", ") || "stress";
    const prevAttempts = user.smokerProfile?.previousAttempts || 0;

    const prompt = `You are an expert smoking cessation counselor. Based on this profile:
- Cigarettes per day: ${cigsPerDay}
- Years smoking: ${years}
- Main triggers: ${triggers}
- Previous quit attempts: ${prevAttempts}

Recommend either "Cold Turkey" or "Gradual Reduction" and explain why in 2 sentences.
Then generate a 7-day action plan with daily tips (one tip per day, 1-2 sentences each).

Return JSON: { "recommendation": "cold_turkey" | "gradual", "explanation": "...", "dailyPlan": [{"day": 1, "tip": "..."},...] }`;

    const fallback = {
      recommendation: cigsPerDay > 20 ? "gradual" : "cold_turkey",
      explanation: cigsPerDay > 20
        ? "With a higher consumption level, gradual reduction minimizes severe withdrawal symptoms and gives your body time to adjust."
        : "With moderate consumption, going cold turkey gives the fastest results and a clean mental break from the habit.",
      dailyPlan: [
        { day: 1, tip: "Remove all cigarettes, lighters, and ashtrays from your environment. Drink plenty of water." },
        { day: 2, tip: "When a craving hits, use the 4-7-8 breathing technique: inhale 4s, hold 7s, exhale 8s." },
        { day: 3, tip: "Keep your hands busy. Try stress balls, drawing, or cooking a new recipe." },
        { day: 4, tip: "Physical withdrawal peaks today. Go for a 20-minute walk to boost endorphins." },
        { day: 5, tip: "Reward yourself! You've saved money. Treat yourself to something you enjoy." },
        { day: 6, tip: "Identify your top trigger situation and create a specific alternative action plan." },
        { day: 7, tip: "You made it through the hardest week! Share your milestone with the community." },
      ],
    };

    const result = await generateJSON(prompt, {
      cacheKey: `quit_plan_${userId}`,
      fallback,
    });

    return res.status(200).json({ success: true, plan: result, remaining });
  } catch (err) {
    console.error("Quit plan suggest error:", err);
    return res.status(500).json({ success: false, message: "Server error generating quit plan" });
  }
};

// ─── POST /api/v1/ai/disease-risk ──────────────────────────
export const analyzeRisk = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;

    const { allowed } = checkRateLimit(userId);
    if (!allowed) return res.status(429).json({ success: false, message: "Rate limit exceeded" });

    const years = Number(user.smokerProfile?.yearsSmoking || user.smokingYears || req.body?.smokingYears || 1);
    const cigsPerDay = Number(user.smokerProfile?.cigarettesPerDay || user.cigarettesPerDay || req.body?.cigarettesPerDay || 10);
    const age = Number(user.age || req.body?.age || 25);
    const packYears = Math.round(((cigsPerDay / 20) * years) * 10) / 10;

    // Deterministic qualitative exposure bands based on clinical pack-year thresholds (no invented percentages)
    const overallBand =
      packYears >= 20 ? "high" : packYears >= 10 ? "elevated" : packYears >= 5 ? "moderate" : "low";

    const deterministicRisks = [
      {
        disease: "COPD (Chronic Obstructive Pulmonary Disease)",
        riskBand: packYears >= 20 ? "high" : packYears >= 10 ? "elevated" : packYears >= 5 ? "moderate" : "low",
        severity: packYears >= 20 ? "critical" : packYears >= 10 ? "high" : packYears >= 5 ? "medium" : "low",
        explanation: `At ${packYears} pack-years, bronchial cilia experience chronic irritation. Quitting halts further structural airway decline.`,
        recoveryFact: "Cilia function begins recovering within 1–9 months after quitting.",
      },
      {
        disease: "Coronary Heart Disease",
        riskBand: packYears >= 15 || age > 40 ? "elevated" : packYears >= 5 ? "moderate" : "low",
        severity: packYears >= 15 ? "high" : packYears >= 8 ? "medium" : "low",
        explanation: "Nicotine and carbon monoxide cause acute vasoconstriction and endothelial stress.",
        recoveryFact: "Excess risk of coronary heart disease drops by ~50% within 1 year smoke-free (WHO/CDC).",
      },
      {
        disease: "Lung Malignancy",
        riskBand: packYears >= 20 ? "high" : packYears >= 10 ? "elevated" : "low",
        severity: packYears >= 25 ? "critical" : packYears >= 15 ? "high" : packYears >= 7 ? "medium" : "low",
        explanation: "Cumulative tobacco smoke exposure is the primary modifiable risk factor for lung malignancy.",
        recoveryFact: "Risk falls by roughly half 10 years after cessation (CDC).",
      },
      {
        disease: "Cerebrovascular Stroke",
        riskBand: packYears >= 15 ? "elevated" : packYears >= 6 ? "moderate" : "low",
        severity: packYears >= 15 ? "high" : packYears >= 6 ? "medium" : "low",
        explanation: "Tobacco toxins increase platelet aggregation and arterial stiffness.",
        recoveryFact: "Stroke risk drops toward that of a non-smoker within 2–5 years of quitting.",
      },
      {
        disease: "Peripheral Artery Disease",
        riskBand: packYears >= 12 ? "elevated" : packYears >= 5 ? "moderate" : "low",
        severity: packYears >= 12 ? "medium" : "low",
        explanation: "Smoking reduces peripheral blood flow and impairs microvascular oxygen delivery.",
        recoveryFact: "Circulation and walking endurance measurably improve within 2–12 weeks of quitting.",
      },
    ];

    let aiSummary = null;
    if (process.env.GEMINI_API_KEY) {
      try {
        const prompt = `Educational wellness summary for ${years} years, ${cigsPerDay} cigs/day (${packYears} pack-years, exposure band: ${overallBand}). Write 2 encouraging, non-diagnostic sentences highlighting how cessation improves cardiovascular and respiratory recovery. Do not invent numeric risk percentages.`;
        aiSummary = await generateText(prompt);
      } catch (_e) {
        aiSummary = null;
      }
    }

    const disclaimer =
      "Educational risk awareness based on your smoking history — not a medical assessment. Consult a doctor for screening.";

    return res.status(200).json({
      success: true,
      data: {
        risks: deterministicRisks,
        packYears,
        overallBand,
        aiSummary,
        aiGenerated: Boolean(aiSummary),
        source: "clinical_pack_year_bands",
        disclaimer,
      },
      risks: deterministicRisks,
      packYears,
      overallBand,
      aiSummary,
      disclaimer,
    });
  } catch (err) {
    console.error("Disease risk error:", err);
    return res.status(500).json({ success: false, message: "Server error analyzing risk" });
  }
};

// ─── POST /api/ai/chat ─────────────────────────────────────
export const chat = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;

    const { message } = req.body;
    if (!message) return res.status(400).json({ success: false, message: "Message is required" });

    const { allowed } = checkRateLimit(userId);
    if (!allowed) return res.status(429).json({ success: false, message: "Rate limit exceeded. Upgrade to Premium for unlimited chat." });

    // Save user message (safe try-catch)
    try {
      await ChatMessage.create({ userId, role: "user", content: message });
    } catch (_e) {}

    // Get recent chat history (last 10 messages)
    let contextMessages = "";
    try {
      const history = await ChatMessage.find({ userId })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();
      contextMessages = history.reverse().map((m) => `${m.role}: ${m.content}`).join("\n");
    } catch (_e) {}

    const isNonSmoker = user.userType === "non-smoker";
    const daysClean = user.streak || 0;
    const quitStrategy = user.smokerProfile?.quitStrategy || user.plan || "gradual";
    const triggers = user.smokerProfile?.triggers?.join(", ") || "stress";
    const sport = user.fitnessProfile?.sport || "General Fitness";
    const fitnessGoal = user.fitnessProfile?.goal || "Endurance & Wellness";

    let systemPrompt = "";
    if (isNonSmoker) {
      systemPrompt = `You are Navjivan, an elite AI sports performance & fitness coach. The user is focusing on ${sport} and their primary goal is ${fitnessGoal}.
Provide: 1) Actionable training & recovery advice 2) Nutrition/hydration tips for Indian diets 3) Mental toughness & focus coaching 4) Brief, punchy conversational replies (2-3 sentences max). Speak like a supportive, high-performance mentor. Use relevant emojis.

Recent conversation:
${contextMessages}

User: ${message}
Assistant:`;
    } else {
      systemPrompt = `You are Navjivan, a compassionate AI wellness coach specializing in smoking cessation. The user has been smoke-free for ${daysClean} days. Their quit strategy is ${quitStrategy}. Their main triggers are ${triggers}. Provide: 1) Empathetic responses 2) Science-backed coping strategies 3) Motivational support 4) Brief, conversational replies (2-3 sentences max). Never be preachy. Speak like a supportive friend. If user expresses severe distress, suggest the Quitline (1800-11-2356).

Recent conversation:
${contextMessages}

User: ${message}
Assistant:`;
    }

    const reply = await generateText(systemPrompt, {
      fallback: isNonSmoker
        ? "Fuel your engine with high-protein whole foods and stay consistent with your training splits! Focus on one rep, one step at a time. What workout are you tackling today? ⚡"
        : "Cravings peak and fade within 3 to 5 minutes. Take three deep diaphragmatic breaths right now. You've got the strength to outlast this urge! 💪",
    });

    // Save assistant response (safe try-catch)
    try {
      await ChatMessage.create({ userId, role: "assistant", content: reply });
    } catch (_e) {}

    return res.status(200).json({ success: true, reply });
  } catch (err) {
    console.error("Chat error:", err);
    return res.status(500).json({ success: false, message: "Server error in chat" });
  }
};

// ─── POST /api/ai/fitness-plan ─────────────────────────────
export const generateFitnessPlan = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;

    const { allowed } = checkRateLimit(userId);
    if (!allowed) return res.status(429).json({ success: false, message: "Rate limit exceeded" });

    const goal = user.fitnessProfile?.goal || req.body?.goal || "general_wellness";
    const level = user.fitnessProfile?.level || req.body?.level || "beginner";
    const sport = user.fitnessProfile?.sport || req.body?.sport || null;
    const days = user.fitnessProfile?.workoutDays || ["Mon", "Wed", "Fri"];

    const prompt = `Generate a structured weekly fitness plan:
- Goal: ${goal}
- Level: ${level}
- Sport: ${sport || "none"}
- Available days: ${days.join(", ")}

Return JSON: { "planName": "...", "tier": "basic|intermediate|advanced", "weeklyPlan": [{ "day": "Mon", "workout": { "name": "...", "exercises": [{ "name": "...", "sets": N, "reps": "N" , "duration": "Xmin" }], "totalDuration": "Xmin" } }] }`;

    const fallback = {
      planName: `${level.charAt(0).toUpperCase() + level.slice(1)} ${goal.replace("_", " ")} Plan`,
      tier: level === "beginner" ? "basic" : level === "intermediate" ? "intermediate" : "advanced",
      weeklyPlan: days.map((day) => ({
        day,
        workout: {
          name: "Full Body Workout",
          exercises: [
            { name: "Bodyweight Squats", sets: 3, reps: "12", duration: "5min" },
            { name: "Push-ups", sets: 3, reps: "10", duration: "5min" },
            { name: "Plank Hold", sets: 3, reps: "30s", duration: "3min" },
            { name: "Lunges", sets: 3, reps: "10 each", duration: "5min" },
          ],
          totalDuration: "30min",
        },
      })),
    };

    const result = await generateJSON(prompt, {
      cacheKey: `fitness_plan_${userId}`,
      fallback,
    });

    return res.status(200).json({ success: true, plan: result });
  } catch (err) {
    console.error("Fitness plan error:", err);
    return res.status(500).json({ success: false, message: "Server error generating fitness plan" });
  }
};

// ─── POST /api/ai/confidence-script ────────────────────────
export const generateConfidenceScript = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;
    const { event, anxietyLevel, trigger } = req.body;

    const { allowed } = checkRateLimit(userId);
    if (!allowed) return res.status(429).json({ success: false, message: "Rate limit exceeded" });

    const sport = user?.fitnessProfile?.sport || "your activity";
    const goal = user?.fitnessProfile?.goal || "performance";
    const subject = event || trigger || "facing a tough moment";

    const prompt = `Generate a personalized 60-second pre-performance mental boost script for someone preparing for: "${subject}". Their sport/goal is ${sport}/${goal}. Their anxiety level is ${anxietyLevel || 5}/10. The script should be calming, empowering, and personal. Use second-person ("you"). Keep it under 150 words.`;

    const fallback = `You've prepared for this moment. Your body knows what to do — trust your training. Take a deep breath in... and slowly exhale. Feel your feet grounded on the earth. You are strong, capable, and ready. When you step forward, remember: this is YOUR moment. Every practice session, every push-up, every early morning has built you for exactly this. You don't need to be perfect — you just need to be present. Breathe. Focus. Go.`;

    const script = await generateText(prompt, { fallback });

    return res.status(200).json({ success: true, script });
  } catch (err) {
    console.error("Confidence script error:", err);
    return res.status(500).json({ success: false, message: "Server error generating script" });
  }
};

// ─── POST /api/ai/analyze-meal ─────────────────────────────
export const analyzeMeal = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;
    const { image, imageBase64, mimeType, mealDescription, description } = req.body;

    const inputImage = image || imageBase64;
    const inputDesc = mealDescription || description;

    if (!inputImage && !inputDesc) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Image or mealDescription is required" },
        message: "Image or mealDescription is required",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        error: {
          code: "AI_UNAVAILABLE",
          message: "AI meal analysis is temporarily unavailable. Please enter meal macros manually or select a preset.",
        },
        message: "AI meal analysis is temporarily unavailable. Please enter meal macros manually or select a preset.",
      });
    }

    const { allowed } = checkRateLimit(userId);
    if (!allowed) return res.status(429).json({ success: false, message: "Rate limit exceeded" });

    let parsed = null;

    if (inputImage) {
      const prompt = `Identify this Indian food and estimate its nutritional content. Return ONLY valid JSON: { "dish_name": "food name", "estimated_calories": number, "protein_g": number, "carbs_g": number, "fats_g": number, "fiber_g": number, "serving_size": "description" }`;
      const result = await analyzeImage(inputImage, prompt, { mimeType: mimeType || "image/jpeg" });
      const clean = typeof result === "string" ? result.replace(/^```json/im, "").replace(/^```/im, "").replace(/```$/m, "").trim() : result;
      parsed = typeof clean === "string" ? JSON.parse(clean) : clean;
    } else {
      const prompt = `Estimate nutritional content for this Indian meal: "${inputDesc}". Return ONLY valid JSON: { "dish_name": "${inputDesc}", "estimated_calories": number, "protein_g": number, "carbs_g": number, "fats_g": number, "fiber_g": number, "serving_size": "1 serving" }`;
      parsed = await generateJSON(prompt);
    }

    return res.status(200).json({ success: true, analysis: parsed });
  } catch (err) {
    console.error("Meal analysis error:", err.message);
    return res.status(503).json({
      success: false,
      error: {
        code: "AI_UNAVAILABLE",
        message: "AI meal analysis failed. Please enter meal macros manually or select a preset.",
      },
      message: "AI meal analysis failed. Please enter meal macros manually or select a preset.",
    });
  }
};

// ─── GET /api/ai/goals-agent ───────────────────────────────
export const runGoalsAgent = async (req, res) => {
  try {
    const user = await resolveUser(req);
    const userId = user._id;

    const prompt = `You are an agentic wellness coach analyzing a user's weekly data:
- Streak: ${user.streak || 0} days
- XP: ${user.xp || 0}
- Level: ${user.level || 1}
- User type: ${user.userType || "smoker"}

Analyze their progress and return JSON: { "insights": ["..."], "adjustments": ["..."], "weeklyGoal": "..." }`;

    const fallback = {
      insights: [
        "You're making steady progress. Keep up the consistency!",
        "Your engagement with the app shows strong commitment.",
      ],
      adjustments: [
        "Try to log your activities more consistently throughout the day.",
      ],
      weeklyGoal: "Maintain your current streak and complete at least 3 daily goals.",
    };

    const result = await generateJSON(prompt, {
      cacheKey: `goals_agent_${userId}`,
      fallback,
    });

    return res.status(200).json({
      success: true,
      agentReport: result,
      summary: result?.weeklyGoal || result?.insights?.join(". "),
    });
  } catch (err) {
    console.error("Goals agent error:", err);
    return res.status(500).json({ success: false, message: "Server error running goals agent" });
  }
};

// ─── GET /api/v1/ai/daily-tip ──────────────────────────────
export const getDailyTip = async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "anon");
    const user = await User.findById(userId).lean();
    const todayKey = new Date().toISOString().slice(0, 10);
    const cacheKey = `daily_tip_${userId}_${todayKey}`;

    if (!req.query.force) {
      const cached = tipCache.get(cacheKey);
      if (cached) {
        return res.status(200).json({
          success: true,
          data: { tip: cached, source: "ai_cached" },
          tip: cached,
        });
      }
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        error: {
          code: "AI_UNAVAILABLE",
          message: "Daily AI tip is unavailable without a configured Gemini key.",
        },
        message: "AI daily tip unavailable",
      });
    }

    const prompt = `Give a concise, practical 1-2 sentence wellness tip for a ${user?.userType === "non-smoker" ? "fitness & stamina" : "smoking cessation"} user on streak day ${user?.streak || 0}. No markdown.`;
    const tip = await generateText(prompt);
    tipCache.set(cacheKey, tip);

    return res.status(200).json({
      success: true,
      data: { tip, source: "ai" },
      tip,
    });
  } catch (err) {
    console.error("Daily tip error:", err.message);
    return res.status(503).json({
      success: false,
      error: {
        code: "AI_UNAVAILABLE",
        message: "Daily AI tip could not be generated right now.",
      },
      message: "AI daily tip unavailable",
    });
  }
};
