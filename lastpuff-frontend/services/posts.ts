import API from "./api";
import { Post } from "../types/post";

export interface FeedResponse {
  success: boolean;
  page: number;
  limit: number;
  posts: Post[];
  total?: number;
}

export const fetchFeed = (
  page = 1,
  limit = 10,
  userType?: "smoker" | "non-smoker",
  postType?: "text" | "achievement" | "milestone" | "challenge"
) => {
  const params = new URLSearchParams();
  params.append("page", String(page));
  params.append("limit", String(limit));
  if (userType) params.append("userType", userType);
  if (postType) params.append("postType", postType);

  return API.get<FeedResponse>(`/api/v1/community/posts?${params.toString()}`);
};

export const fetchMyPosts = (userId: string) =>
  API.get<{ success: boolean; posts: Post[] }>(`/api/v1/community/posts/user/${userId}`);

export const toggleLike = (postId: string) =>
  API.post<{ success: boolean; isLiked: boolean; likesCount: number }>(
    `/api/v1/community/posts/${postId}/like`
  );

export const createPost = (formData: FormData) =>
  API.post<{ success: boolean; post: Post }>(`/api/v1/community/posts`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

export const deletePost = (postId: string) =>
  API.delete<{ success: boolean; message: string }>(`/api/v1/community/posts/${postId}`);

export const reportPost = (postId: string, reason: string, description?: string) =>
  API.post<{ success: boolean; message: string }>(`/api/v1/community/posts/${postId}/report`, {
    reason,
    description,
  });

export const fetchComments = (postId: string) =>
  API.get<{ success: boolean; comments: any[] }>(`/api/v1/community/posts/${postId}/comments`);

export const createComment = (postId: string, content: string) =>
  API.post<{ success: boolean; comment: any }>(`/api/v1/community/posts/${postId}/comments`, {
    content,
  });

export const deleteComment = (commentId: string, postId?: string) => {
  if (postId) {
    return API.delete<{ success: boolean; message: string }>(
      `/api/v1/community/posts/${postId}/comments/${commentId}`
    );
  }
  return API.delete<{ success: boolean; message: string }>(
    `/api/v1/community/comments/${commentId}`
  );
};
