import FitSquad from "../models/FitSquad.js";
import mongoose from "mongoose";

export const getPublicSquads = async (req, res, next) => {
  try {
    const squads = await FitSquad.find({ isPublic: true, archived: { $ne: true } })
      .populate("createdBy", "name level userType")
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: squads, squads });
  } catch (err) {
    next(err);
  }
};

export const createSquad = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { name, description, goalTitle, targetDays = 14, maxMembers = 20 } = req.body;

    if (!name || !name.trim()) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Squad name is required" },
      });
    }

    const membersCap = Math.max(2, Math.min(100, Number(maxMembers) || 20));
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + Number(targetDays));

    const squad = await FitSquad.create({
      name: name.trim().slice(0, 100),
      description: (description || "Together we conquer cravings and build strength.").slice(0, 500),
      createdBy: userId,
      maxMembers: membersCap,
      members: [
        {
          userId,
          role: "admin",
          joinedAt: new Date(),
        },
      ],
      goals: [
        {
          title: goalTitle || "7-Day Consistent Streak",
          targetDate,
          completionRate: 0,
        },
      ],
    });

    res.status(201).json({ success: true, data: squad });
  } catch (err) {
    next(err);
  }
};

export const joinSquad = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid squad id" },
      });
    }

    const squad = await FitSquad.findById(id);
    if (!squad || squad.archived) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Squad not found" },
      });
    }

    const alreadyJoined = squad.members.some((m) => m.userId.toString() === userId.toString());
    if (alreadyJoined) {
      return res.status(409).json({
        success: false,
        error: { code: "ALREADY_JOINED", message: "Already a member of this squad" },
        message: "Already a member of this squad",
      });
    }

    if (squad.members.length >= squad.maxMembers) {
      return res.status(400).json({
        success: false,
        error: { code: "SQUAD_FULL", message: "This squad is currently full" },
        message: "This squad is currently full",
      });
    }

    squad.members.push({
      userId,
      role: "member",
      joinedAt: new Date(),
    });

    await squad.save();
    res.json({ success: true, data: squad, message: "Joined squad successfully" });
  } catch (err) {
    next(err);
  }
};

export const leaveSquad = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid squad id" },
      });
    }

    const squad = await FitSquad.findById(id);
    if (!squad) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Squad not found" },
      });
    }

    const memberIndex = squad.members.findIndex((m) => m.userId.toString() === userId.toString());
    if (memberIndex === -1) {
      return res.status(400).json({
        success: false,
        error: { code: "NOT_A_MEMBER", message: "You are not a member of this squad" },
        message: "You are not a member of this squad",
      });
    }

    squad.members.splice(memberIndex, 1);

    if (squad.members.length === 0) {
      squad.archived = true;
    } else if (squad.createdBy.toString() === userId.toString()) {
      squad.createdBy = squad.members[0].userId;
      squad.members[0].role = "admin";
    }

    await squad.save();
    return res.status(200).json({
      success: true,
      data: squad,
      message: "Left squad successfully",
    });
  } catch (err) {
    next(err);
  }
};

export const getSquadById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid squad id" },
      });
    }

    const squad = await FitSquad.findById(id)
      .populate("members.userId", "name level userType xp streak")
      .populate("createdBy", "name level")
      .lean();

    if (!squad || squad.archived) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Squad not found" },
      });
    }

    res.json({ success: true, data: squad });
  } catch (err) {
    next(err);
  }
};

export default {
  getPublicSquads,
  createSquad,
  joinSquad,
  leaveSquad,
  getSquadById,
};
