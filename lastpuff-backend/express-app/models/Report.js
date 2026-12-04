import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      required: true,
      index: true,
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ["pending", "reviewed", "dismissed", "actioned"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true }
);

// Prevent duplicate reports for the same post by the same user
reportSchema.index({ postId: 1, reporterId: 1 }, { unique: true });

export const Report = mongoose.models.Report || mongoose.model("Report", reportSchema);
export default Report;
