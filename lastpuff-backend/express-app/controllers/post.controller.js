import { Post } from "../models/post.model.js";
import { Comment } from "../models/comment.model.js";
import { Report } from "../models/Report.js";
import User from "../models/User.js";
import { uploadToCloudinary } from "../utils/cloudinary.js";
import cloudinary from "../config/cloudinary.js";
import mongoose from "mongoose";
import logger from "../utils/logger.js";

/**
 * Create a post (text optional, images optional)
 */
export const createPost = async (req, res, next) => {
  try {
    const rawContent = req.body.content;
    const content = rawContent ? rawContent.trim() : "";
    const authorId = req.user?._id;

    if (!authorId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Unauthorized" },
      });
    }

    if (!content && (!req.files || req.files.length === 0)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Post must contain text or images" },
        message: "Post must contain text or images",
      });
    }

    if (content.length > 2000) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Post content cannot exceed 2000 characters" },
      });
    }

    const images = [];
    if (req.files && req.files.length) {
      for (const file of req.files) {
        try {
          if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) {
            const uploaded = await uploadToCloudinary(file.buffer, "lastpuff-posts");
            images.push({
              public_id: uploaded.public_id,
              url: uploaded.secure_url,
            });
          } else {
            // Local base64 data uri fallback when Cloudinary is not configured in dev
            const base64 = file.buffer.toString("base64");
            images.push({
              public_id: `local_${Date.now()}`,
              url: `data:${file.mimetype};base64,${base64}`,
            });
          }
        } catch (uploadErr) {
          logger.warn("Image upload failed, falling back:", uploadErr.message);
        }
      }
    }

    const userType = req.body.userType || req.user?.userType || "smoker";
    const postType = req.body.postType || "text";
    const challengeId = req.body.challengeId || null;

    const post = await Post.create({
      author: authorId,
      content,
      images,
      userType,
      postType,
      challengeId,
    });

    const populatedPost = await Post.findById(post._id).populate("author", "name email profileImageUrl userType").lean();

    return res.status(201).json({
      success: true,
      data: populatedPost,
      post: populatedPost,
      message: "Post created",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get feed (paginated) + add isLiked flag
 */
export const getFeed = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || "10", 10)));
    const skip = (page - 1) * limit;

    const query = { isDeleted: false };
    if (req.query.userType && req.query.userType !== "all" && req.query.userType !== "both") {
      query.userType = { $in: [req.query.userType, "both"] };
    }
    if (req.query.postType && req.query.postType !== "all") {
      query.postType = req.query.postType;
    }

    const [posts, total] = await Promise.all([
      Post.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name email profileImageUrl userType")
        .lean(),
      Post.countDocuments(query),
    ]);

    const userId = req.user?._id?.toString();

    const updated = posts.map((post) => ({
      ...post,
      isLiked: (post.likes || []).some((id) => id.toString() === userId),
    }));

    return res.status(200).json({
      success: true,
      data: updated,
      posts: updated,
      meta: {
        page,
        limit,
        total,
        hasMore: skip + posts.length < total,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get single post (with isLiked)
 */
export const getPostById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid post id" } });
    }

    const post = await Post.findOne({ _id: id, isDeleted: false })
      .populate("author", "name email profileImageUrl userType")
      .lean();

    if (!post) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Post not found" } });
    }

    const userId = req.user?._id?.toString();
    const formatted = {
      ...post,
      isLiked: (post.likes || []).some((x) => x.toString() === userId),
    };

    return res.status(200).json({
      success: true,
      data: formatted,
      post: formatted,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get posts for a specific user
 */
export const getUserPosts = async (req, res, next) => {
  try {
    const userId = req.params.userId || req.params.id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid user id" } });
    }

    const posts = await Post.find({ author: userId, isDeleted: false })
      .sort({ createdAt: -1 })
      .populate("author", "name email profileImageUrl userType")
      .lean();

    const loggedInId = req.user?._id?.toString();
    const updated = posts.map((post) => ({
      ...post,
      isLiked: (post.likes || []).some((id) => id.toString() === loggedInId),
    }));

    return res.status(200).json({
      success: true,
      data: updated,
      posts: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Toggle like / unlike
 */
export const toggleLike = async (req, res, next) => {
  try {
    const postId = req.params.id;
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    }

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid post id" } });
    }

    const post = await Post.findOne({ _id: postId, isDeleted: false });
    if (!post) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Post not found" } });
    }

    const hasLiked = post.likes.some((id) => id.toString() === userId.toString());

    if (hasLiked) {
      post.likes = post.likes.filter((id) => id.toString() !== userId.toString());
      post.likesCount = Math.max(0, post.likesCount - 1);
      await post.save();

      return res.status(200).json({
        success: true,
        data: { isLiked: false, likesCount: post.likesCount },
        isLiked: false,
        likesCount: post.likesCount,
        message: "Post unliked",
      });
    } else {
      post.likes.push(userId);
      post.likesCount = post.likes.length;
      await post.save();

      return res.status(200).json({
        success: true,
        data: { isLiked: true, likesCount: post.likesCount },
        isLiked: true,
        likesCount: post.likesCount,
        message: "Post liked",
      });
    }
  } catch (error) {
    next(error);
  }
};

/**
 * Delete Post (author only)
 */
export const deletePost = async (req, res, next) => {
  try {
    const postId = req.params.id;
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    }

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid post id" } });
    }

    const post = await Post.findById(postId);
    if (!post || post.isDeleted) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Post not found" } });
    }

    if (post.author.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Not allowed to delete this post" },
        message: "Not allowed to delete this post",
      });
    }

    // Delete Cloudinary images if present
    if (post.images && post.images.length) {
      for (const img of post.images) {
        try {
          if (img.public_id && !img.public_id.startsWith("local_")) {
            await cloudinary.uploader.destroy(img.public_id);
          }
        } catch (err) {
          logger.warn("Cloudinary destroy warning:", err.message);
        }
      }
    }

    await Comment.deleteMany({ post: post._id });
    await Post.deleteOne({ _id: post._id });

    return res.status(200).json({
      success: true,
      data: null,
      message: "Post deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Report Post (Real persistence with Report model)
 */
export const reportPost = async (req, res, next) => {
  try {
    const postId = req.params.id;
    const reporterId = req.user?._id;
    const { reason = "Inappropriate content" } = req.body;

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid post id" } });
    }

    const post = await Post.findOne({ _id: postId, isDeleted: false });
    if (!post) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Post not found" } });
    }

    // Check for existing report by this user
    const existing = await Report.findOne({ postId, reporterId });
    if (existing) {
      return res.status(200).json({
        success: true,
        data: existing,
        message: "You have already reported this post. Our team is reviewing it.",
      });
    }

    const report = await Report.create({
      postId,
      reporterId,
      reason: String(reason).slice(0, 500),
    });

    await Post.updateOne({ _id: postId }, { $inc: { reportsCount: 1 } });

    return res.status(201).json({
      success: true,
      data: report,
      message: "Post reported for moderator review",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get Reports (Admin only)
 */
export const getReports = async (req, res, next) => {
  try {
    const adminEmail = process.env.ADMIN_SEED_EMAIL || "admin@navjivan.app";
    const user = await User.findById(req.user?._id).lean();

    if (!user || (user.email !== adminEmail && user.role !== "admin")) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Admin access required" },
      });
    }

    const reports = await Report.find()
      .populate("postId")
      .populate("reporterId", "name email")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: reports,
      reports,
    });
  } catch (error) {
    next(error);
  }
};

export default {
  createPost,
  getFeed,
  getPostById,
  getUserPosts,
  toggleLike,
  deletePost,
  reportPost,
  getReports,
};
