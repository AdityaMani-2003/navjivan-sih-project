import { Comment } from "../models/comment.model.js";
import { Post } from "../models/post.model.js";
import mongoose from "mongoose";

// CREATE COMMENT
export const createComment = async (req, res, next) => {
  try {
    const postId = req.params.postId || req.params.id;
    const { content } = req.body;

    if (!content || content.trim().length === 0) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Comment cannot be empty" } });
    }

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid post id" } });
    }

    const post = await Post.findById(postId);
    if (!post || post.isDeleted) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Post not found" } });
    }

    const comment = await Comment.create({
      post: postId,
      author: req.user._id,
      content: content.trim().slice(0, 1000),
    });

    // increase comment count
    post.commentsCount = (post.commentsCount || 0) + 1;
    await post.save();

    const populated = await Comment.findById(comment._id).populate("author", "name email profileImageUrl userType").lean();

    return res.status(201).json({
      success: true,
      data: populated,
      comment: populated,
      message: "Comment added",
    });
  } catch (error) {
    next(error);
  }
};

// GET COMMENTS FOR POST
export const getComments = async (req, res, next) => {
  try {
    const postId = req.params.postId || req.params.id;

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid post id" } });
    }

    const comments = await Comment.find({ post: postId, isDeleted: false })
      .populate("author", "name email profileImageUrl userType")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      data: comments,
      comments,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE COMMENT
export const deleteComment = async (req, res, next) => {
  try {
    const commentId = req.params.commentId || req.params.id;

    if (!mongoose.Types.ObjectId.isValid(commentId)) {
      return res.status(422).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid comment id" } });
    }

    const comment = await Comment.findById(commentId);
    if (!comment || comment.isDeleted) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Comment not found" } });
    }

    if (comment.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Not allowed to delete this comment" } });
    }

    await Comment.deleteOne({ _id: commentId });

    // decrease comment count
    await Post.updateOne(
      { _id: comment.post },
      { $inc: { commentsCount: -1 } }
    );

    res.status(200).json({
      success: true,
      data: null,
      message: "Comment deleted",
    });
  } catch (error) {
    next(error);
  }
};

export default {
  createComment,
  getComments,
  deleteComment,
};
