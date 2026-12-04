import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dayjs from "dayjs";
import User from "../models/User.js";

const getSecrets = () => {
  const jwtSecret = process.env.JWT_SECRET;
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;
  if (!jwtSecret) {
    throw new Error("SERVER_CONFIG_ERROR: JWT_SECRET environment variable is missing");
  }
  if (!jwtRefreshSecret) {
    throw new Error("SERVER_CONFIG_ERROR: JWT_REFRESH_SECRET environment variable is missing");
  }
  return { jwtSecret, jwtRefreshSecret };
};

const createToken = (userId, userType) => {
  const { jwtSecret } = getSecrets();
  return jwt.sign(
    { id: userId.toString(), userType: userType || "smoker" },
    jwtSecret,
    { expiresIn: "7d" } // 7-day max mobile-friendly session
  );
};

const createRefreshToken = (userId) => {
  const { jwtRefreshSecret } = getSecrets();
  return jwt.sign(
    { id: userId.toString() },
    jwtRefreshSecret,
    { expiresIn: "30d" }
  );
};

const sanitizeUser = (user) => {
  const obj = typeof user.toObject === "function" ? user.toObject() : { ...user };
  delete obj.passwordHash;
  return obj;
};

export const signup = async (req, res, next) => {
  try {
    const { name, email, password, age, height, weight, plan, userType, timezone } = req.body;

    if (!name || !email || !password) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Name, email and password are required" },
        message: "Name, email and password are required",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Please provide a valid email address" },
        message: "Invalid email address",
      });
    }

    if (password.length < 8) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Password must be at least 8 characters long" },
        message: "Password must be at least 8 characters",
      });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { code: "USER_EXISTS", message: "This email is already registered. Please log in instead." },
        message: "Email already registered",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      age: age ? Number(age) : undefined,
      heightCm: height ? Number(height) : undefined,
      weightKg: weight ? Number(weight) : undefined,
      plan: plan === "aggressive" ? "aggressive" : "gradual",
      userType: userType === "non-smoker" ? "non-smoker" : (userType === "smoker" ? "smoker" : null),
      timezone: timezone || "Asia/Kolkata",
    });

    const token = createToken(user._id, user.userType);
    const refreshToken = createRefreshToken(user._id);
    const safeUser = sanitizeUser(user);

    return res.status(201).json({
      success: true,
      data: { token, refreshToken, user: safeUser },
      token,
      refreshToken,
      user: safeUser,
    });
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Email and password are required" },
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
        message: "Invalid email or password",
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
        message: "Invalid email or password",
      });
    }

    const token = createToken(user._id, user.userType);
    const refreshToken = createRefreshToken(user._id);
    const safeUser = sanitizeUser(user);

    return res.status(200).json({
      success: true,
      data: { token, refreshToken, user: safeUser },
      token,
      refreshToken,
      user: safeUser,
    });
  } catch (err) {
    next(err);
  }
};

export const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken: rt } = req.body;
    if (!rt) {
      return res.status(400).json({
        success: false,
        error: { code: "MISSING_TOKEN", message: "Refresh token is required" },
        message: "Refresh token required",
      });
    }

    const { jwtRefreshSecret } = getSecrets();
    let decoded;
    try {
      decoded = jwt.verify(rt, jwtRefreshSecret);
    } catch (_err) {
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_TOKEN", message: "Invalid or expired refresh token" },
        message: "Invalid or expired refresh token",
      });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "USER_NOT_FOUND", message: "User account not found" },
        message: "User not found",
      });
    }

    const newToken = createToken(user._id, user.userType);
    const newRefreshToken = createRefreshToken(user._id);

    return res.status(200).json({
      success: true,
      data: { token: newToken, refreshToken: newRefreshToken },
      token: newToken,
      refreshToken: newRefreshToken,
    });
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required" },
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "User not found" },
      });
    }

    const {
      name,
      age,
      heightCm,
      weightKg,
      plan,
      cigarettesPerDay,
      pricePerPack,
      pricePerCigarette,
      smokingYears,
      quitDate,
      expoPushToken,
      userType,
      timezone,
      smokerProfile,
      fitnessProfile,
      emergencyContact,
      profileImageUrl,
      onboardingComplete,
      onboardingStep,
    } = req.body;

    if (name !== undefined) user.name = name.trim();
    if (age !== undefined) user.age = Number(age);
    if (heightCm !== undefined) user.heightCm = Number(heightCm);
    if (weightKg !== undefined) user.weightKg = Number(weightKg);
    if (plan !== undefined) user.plan = plan;
    if (userType !== undefined) user.userType = userType;
    if (timezone !== undefined) user.timezone = timezone;
    if (cigarettesPerDay !== undefined) user.cigarettesPerDay = Number(cigarettesPerDay);
    if (pricePerPack !== undefined) {
      user.pricePerPack = Number(pricePerPack);
      if (pricePerCigarette === undefined && Number(pricePerPack) > 0) {
        user.pricePerCigarette = Math.round(Number(pricePerPack) / 20) || 10;
      }
    }
    if (pricePerCigarette !== undefined) user.pricePerCigarette = Number(pricePerCigarette);
    if (smokingYears !== undefined) user.smokingYears = Number(smokingYears);
    if (quitDate !== undefined) {
      user.quitDate = quitDate;
      const quit = dayjs(quitDate);
      if (quit.isValid()) {
        const diffDays = Math.max(0, dayjs().diff(quit, "day"));
        user.streak = diffDays;
      }
    }
    if (expoPushToken !== undefined) user.expoPushToken = expoPushToken;
    if (profileImageUrl !== undefined) user.profileImageUrl = profileImageUrl;
    if (onboardingComplete !== undefined) user.onboardingComplete = Boolean(onboardingComplete);
    if (onboardingStep !== undefined) user.onboardingStep = String(onboardingStep);

    if (smokerProfile !== undefined) {
      user.smokerProfile = { ...(user.smokerProfile?.toObject?.() || {}), ...smokerProfile };
    }
    if (fitnessProfile !== undefined) {
      user.fitnessProfile = { ...(user.fitnessProfile?.toObject?.() || {}), ...fitnessProfile };
    }
    if (emergencyContact !== undefined) {
      user.emergencyContact = { ...(user.emergencyContact?.toObject?.() || {}), ...emergencyContact };
    }

    await user.save();
    const safeUser = sanitizeUser(user);

    return res.status(200).json({
      success: true,
      data: safeUser,
      user: safeUser,
      message: "Profile updated successfully",
    });
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const user = await User.findById(userId).select("-passwordHash");
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "User not found" },
      });
    }
    return res.status(200).json({
      success: true,
      data: user,
      user,
    });
  } catch (err) {
    next(err);
  }
};

export const logout = async (req, res) => {
  return res.status(200).json({
    success: true,
    data: null,
    message: "Logged out successfully",
  });
};

export const deleteAccount = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (userId) {
      await User.deleteOne({ _id: userId });
    }
    return res.status(200).json({
      success: true,
      data: null,
      message: "Account deleted successfully",
    });
  } catch (err) {
    next(err);
  }
};

export default {
  signup,
  login,
  refreshToken,
  updateProfile,
  getMe,
  logout,
  deleteAccount,
};
