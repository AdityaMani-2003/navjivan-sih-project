import User from "../models/User.js";
import SmokingProfile from "../models/SmokingProfile.js";
import FitnessProfile from "../models/FitnessProfile.js";
import Plan from "../models/Plan.js";
import dayjs from "dayjs";

export const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("-passwordHash").lean();
    if (!user) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "User not found" } });
    }

    const [smokerProfile, fitnessProfile, activePlan] = await Promise.all([
      user.userType === "smoker" ? SmokingProfile.findOne({ userId: user._id }).lean() : null,
      user.userType === "non-smoker" ? FitnessProfile.findOne({ userId: user._id }).lean() : null,
      Plan.findOne({ userId: user._id, status: "active" }).lean(),
    ]);

    const payload = {
      ...user,
      smokerProfile,
      fitnessProfile,
      activePlan,
    };

    res.json({
      success: true,
      data: payload,
      user: payload,
    });
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "User not found" } });
    }

    const {
      name,
      age,
      gender,
      heightCm,
      weightKg,
      plan,
      userType,
      timezone,
      cigarettesPerDay,
      pricePerPack,
      pricePerCigarette,
      smokingYears,
      quitDate,
      expoPushToken,
      fcmToken,
      profileImageUrl,
      emergencyContact,
      onboardingComplete,
      onboardingStep,
      smokerProfile,
      fitnessProfile,
    } = req.body;

    if (name !== undefined) user.name = String(name).trim();
    if (age !== undefined) user.age = Number(age);
    if (gender !== undefined) user.gender = gender;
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
        user.streak = Math.max(0, dayjs().diff(quit, "day"));
      }
    }
    if (expoPushToken !== undefined) user.expoPushToken = expoPushToken;
    if (fcmToken !== undefined) user.fcmToken = fcmToken;
    if (profileImageUrl !== undefined) user.profileImageUrl = profileImageUrl;
    if (onboardingComplete !== undefined) user.onboardingComplete = Boolean(onboardingComplete);
    if (onboardingStep !== undefined) user.onboardingStep = String(onboardingStep);

    if (smokerProfile !== undefined) {
      user.smokerProfile = { ...(user.smokerProfile?.toObject?.() || {}), ...smokerProfile };
      await SmokingProfile.findOneAndUpdate(
        { userId },
        { ...smokerProfile, userId },
        { upsert: true }
      );
    }
    if (fitnessProfile !== undefined) {
      user.fitnessProfile = { ...(user.fitnessProfile?.toObject?.() || {}), ...fitnessProfile };
      await FitnessProfile.findOneAndUpdate(
        { userId },
        { ...fitnessProfile, userId },
        { upsert: true }
      );
    }
    if (emergencyContact !== undefined) {
      user.emergencyContact = { ...(user.emergencyContact?.toObject?.() || {}), ...emergencyContact };
    }

    await user.save();
    const sanitized = user.toObject();
    delete sanitized.passwordHash;

    res.json({
      success: true,
      data: sanitized,
      user: sanitized,
      message: "Profile updated successfully",
    });
  } catch (err) {
    next(err);
  }
};

export const setUserType = async (req, res, next) => {
  try {
    const { userType } = req.body;
    if (!["smoker", "non-smoker"].includes(userType)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "userType must be 'smoker' or 'non-smoker'" },
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { userType },
      { new: true }
    ).select("-passwordHash");

    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

export default {
  getProfile,
  updateProfile,
  setUserType,
};
