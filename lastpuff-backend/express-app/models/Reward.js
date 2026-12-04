import mongoose from "mongoose";

const rewardSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    xpEarned: { type: Number, required: true },
    source: {
      type: String,
      default: "other",
    },
    description: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("Reward", rewardSchema);
