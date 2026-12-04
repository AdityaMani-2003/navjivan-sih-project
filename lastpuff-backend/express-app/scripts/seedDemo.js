import bcrypt from "bcryptjs";
import User from "../models/User.js";
import logger from "../utils/logger.js";

export const seedDemoUser = async () => {
  if (process.env.NODE_ENV === "production" || process.env.ENABLE_DEMO_SEED !== "true") {
    return null;
  }

  try {
    const demoEmail = "demo@navjivan.app";
    let user = await User.findOne({ email: demoEmail });
    if (!user) {
      const passwordHash = await bcrypt.hash("DemoPass123!", 10);
      user = await User.create({
        name: "Aditya (Demo Pioneer)",
        email: demoEmail,
        passwordHash,
        userType: "smoker",
        role: "user",
        subscriptionTier: "free",
        onboardingComplete: true,
        onboardingStep: "completed",
        timezone: "Asia/Kolkata",
        streak: 5,
        xp: 350,
        level: 2,
        cigarettesPerDay: 12,
        pricePerPack: 220,
        pricePerCigarette: 11,
      });
      logger.info("🌱 Demo user seeded successfully: demo@navjivan.app / DemoPass123!");
    }
    return user;
  } catch (err) {
    logger.error("Failed to seed demo user:", err.message);
    return null;
  }
};

export default seedDemoUser;
