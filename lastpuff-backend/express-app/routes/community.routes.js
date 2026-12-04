import express from "express";
import {
  createPost,
  getFeed,
  getPostById,
  getUserPosts,
  toggleLike,
  deletePost,
  reportPost,
  getReports,
} from "../controllers/post.controller.js";
import { createComment, getComments, deleteComment } from "../controllers/comment.controller.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { upload } from "../middlewares/multer.middleware.js";

const router = express.Router();

router.use(authMiddleware);

// Feed & Post Creation
router.get("/posts", getFeed);
router.post("/posts", upload.array("images", 4), createPost);
router.get("/posts/:id", getPostById);
router.get("/posts/user/:userId", getUserPosts);
router.delete("/posts/:id", deletePost);

// Interactions
router.post("/posts/:id/like", toggleLike);
router.post("/posts/:id/comments", createComment);
router.get("/posts/:id/comments", getComments);
router.delete("/posts/:postId/comments/:commentId", deleteComment);
router.delete("/comments/:commentId", deleteComment);

// Moderation
router.post("/posts/:id/report", reportPost);
router.get("/reports", getReports);

export default router;
