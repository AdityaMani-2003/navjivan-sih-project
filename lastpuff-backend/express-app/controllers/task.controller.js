import Task from "../models/Task.js";
import User from "../models/User.js";
import Plan from "../models/Plan.js";
import Progress from "../models/Progress.js";
import { getUserDayStartUtc } from "../utils/date.js";
import dayjs from "dayjs";

export const getTasksToday = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).lean();
    const today = getUserDayStartUtc(new Date(), user?.timezone);

    let tasks = await Task.find({ userId, date: today }).sort({ createdAt: 1 }).lean();

    // If no tasks exist for today, generate them from the active plan or standard defaults
    if (!tasks || tasks.length === 0) {
      const isSmoker = user?.userType !== "non-smoker";

      // 1. Check for an active plan
      const activePlan = await Plan.findOne({ userId, status: "active" })
        .sort({ createdAt: -1 })
        .lean();

      let planTasks = [];
      let planId = null;

      if (activePlan && activePlan.weeklyStructure && activePlan.weeklyStructure.length > 0) {
        planId = activePlan._id;
        const planStart = dayjs(activePlan.startDate || activePlan.createdAt);
        const diffDays = Math.max(0, dayjs().diff(planStart, "day"));
        const currentWeekNum = Math.floor(diffDays / 7) + 1;

        // Find the matching week or the latest available week
        const weekDef =
          activePlan.weeklyStructure.find((w) => w.week === currentWeekNum) ||
          activePlan.weeklyStructure[activePlan.weeklyStructure.length - 1];

        const weekTasks = weekDef?.dailyTasks || weekDef?.tasks;
        if (weekDef && Array.isArray(weekTasks) && weekTasks.length > 0) {
          planTasks = weekTasks.map((t) => ({
            userId,
            planId,
            date: today,
            title: t.title,
            description: t.description || `Week ${weekDef.week} focus task`,
            category: t.category || (isSmoker ? "cessation" : "fitness"),
            duration: Number(t.duration || 5),
            xpReward: Number(t.xpReward || 25),
            status: "pending",
          }));
        }
      }

      // 2. If no plan tasks, generate structured defaults
      if (planTasks.length === 0) {
        const defaultTasks = isSmoker
          ? [
              {
                title: "Morning 4-7-8 Breathing (5 min)",
                description: "Calm the nervous system before your first morning trigger.",
                category: "mindfulness",
                duration: 5,
                xpReward: 25,
              },
              {
                title: "Drink 2 glasses of water",
                description: "Flush cellular toxins and reduce oral craving urges.",
                category: "nutrition",
                duration: 2,
                xpReward: 15,
              },
              {
                title: "Log your cravings in SOS room",
                description: "Track each craving episode to identify personal triggers.",
                category: "cessation",
                duration: 1,
                xpReward: 30,
              },
            ]
          : [
              {
                title: "15-minute Morning Mobility Stretch",
                description: "Awaken major muscle groups and mobilize joints.",
                category: "fitness",
                duration: 15,
                xpReward: 30,
              },
              {
                title: "Log 2.5 Litres of water today",
                description: "Hydrate optimal energy output.",
                category: "nutrition",
                duration: 2,
                xpReward: 20,
              },
              {
                title: "Achieve 5,000 Padyatra Steps",
                description: "Build steady daily cardiovascular volume.",
                category: "padyatra",
                duration: 30,
                xpReward: 35,
              },
            ];

        planTasks = defaultTasks.map((t) => ({
          userId,
          planId: planId || null,
          date: today,
          title: t.title,
          description: t.description,
          category: t.category,
          duration: t.duration,
          xpReward: t.xpReward,
          status: "pending",
        }));
      }

      const inserted = await Task.insertMany(planTasks);
      tasks = inserted.map((t) => t.toObject());
    }

    res.json({
      success: true,
      data: tasks,
      tasks,
    });
  } catch (err) {
    next(err);
  }
};

export const getTasksWeek = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("timezone").lean();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const startUtc = getUserDayStartUtc(sevenDaysAgo, user?.timezone);

    const tasks = await Task.find({
      userId,
      date: { $gte: startUtc },
    })
      .sort({ date: -1 })
      .lean();

    res.json({ success: true, data: tasks, tasks });
  } catch (err) {
    next(err);
  }
};

export const completeTask = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const user = await User.findById(userId);

    const task = await Task.findOne({ _id: id, userId });
    if (!task) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Task not found" } });
    }

    const wasAlreadyCompleted = task.status === "completed";
    task.status = "completed";
    task.completedAt = new Date();
    await task.save();

    let xpAwarded = 0;
    if (!wasAlreadyCompleted) {
      xpAwarded = task.xpReward || 25;

      // Increment User XP
      await User.findByIdAndUpdate(userId, {
        $inc: { xp: xpAwarded },
      });

      // Update today's Progress document
      const today = getUserDayStartUtc(new Date(), user?.timezone);
      await Progress.findOneAndUpdate(
        { userId, date: today },
        {
          $inc: {
            tasksCompleted: 1,
            xpEarned: xpAwarded,
          },
        },
        { upsert: true }
      );
    }

    res.json({
      success: true,
      data: {
        task,
        xpAwarded,
      },
      task,
      xpAwarded,
    });
  } catch (err) {
    next(err);
  }
};

export const skipTask = async (req, res, next) => {
  try {
    const { id } = req.params;
    const task = await Task.findOneAndUpdate(
      { _id: id, userId: req.user._id },
      { $set: { status: "skipped" } },
      { new: true }
    );

    if (!task) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Task not found" } });
    }

    res.json({ success: true, data: task, task });
  } catch (err) {
    next(err);
  }
};

export default {
  getTasksToday,
  getTasksWeek,
  completeTask,
  skipTask,
};
