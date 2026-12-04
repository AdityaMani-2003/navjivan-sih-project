import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { Platform } from "react-native";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ---------------- DYNAMIC BASE URL RESOLUTION ----------------
export function getDynamicBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (Platform.OS === "web") {
    return "http://localhost:5000";
  }
  // Try to derive host IP directly from Expo Metro bundler for physical devices on same WiFi
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest?.debuggerHost ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;
  if (hostUri) {
    const ip = hostUri.split(":")[0];
    if (ip && ip !== "localhost" && ip !== "127.0.0.1") {
      return `http://${ip}:5000`;
    }
  }
  return "http://localhost:5000";
}

const BASE_URL = getDynamicBaseUrl();

// ---------------- AXIOS INSTANCE ----------------
const API = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request Interceptor: Attach dynamic base URL and current Bearer token
API.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  config.baseURL = getDynamicBaseUrl();

  // If token is not already in header, pull from AsyncStorage
  if (!config.headers.Authorization) {
    try {
      const storedToken = await AsyncStorage.getItem("token");
      if (storedToken) {
        config.headers.Authorization = `Bearer ${storedToken}`;
      }
    } catch (_e) {
      // Storage access failed or unavailable
    }
  }

  return config;
});

// ---------------- 401 REFRESH TOKEN INTERCEPTOR ----------------
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: Error | null, token: string | null = null) => {
  failedQueue.forEach((promise) => {
    if (error) {
      promise.reject(error);
    } else {
      promise.resolve(token);
    }
  });
  failedQueue = [];
};

API.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Only intercept 401 errors from authenticated routes (not login/signup/refresh-token)
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/signup") &&
      !originalRequest.url?.includes("/auth/refresh-token")
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return API(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const storedRefreshToken = await AsyncStorage.getItem("refreshToken");
        if (!storedRefreshToken) {
          throw new Error("No refresh token available");
        }

        const refreshRes = await axios.post(
          `${getDynamicBaseUrl()}/api/v1/auth/refresh-token`,
          { refreshToken: storedRefreshToken }
        );

        const newAccessToken =
          refreshRes.data?.data?.token || refreshRes.data?.token;

        if (!newAccessToken) {
          throw new Error("Invalid token refresh payload");
        }

        // Save new access token
        await AsyncStorage.setItem("token", newAccessToken);
        setAuthToken(newAccessToken);

        processQueue(null, newAccessToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return API(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr as Error, null);
        // Clear auth on session expiry
        await AsyncStorage.multiRemove(["token", "user", "refreshToken"]).catch(() => {});
        setAuthToken(null);
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ----- TOKEN HANDLING -----
export const setAuthToken = (token: string | null) => {
  if (token) {
    API.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete API.defaults.headers.common["Authorization"];
  }
};

// ---------- AUTH (Canonical /api/v1/auth) ----------
export const login = (email: string, password: string) =>
  API.post<any>("/api/v1/auth/login", { email, password });

export const signup = (
  name: string,
  email: string,
  password: string,
  userType?: "smoker" | "non-smoker",
  age?: number,
  height?: number,
  weight?: number,
  plan?: string,
  timezone?: string
) =>
  API.post<any>("/api/v1/auth/signup", {
    name,
    email,
    password,
    userType,
    age,
    height,
    weight,
    plan,
    timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
  });

export const getMe = () =>
  API.get<any>("/api/v1/auth/me");

export const updateProfile = (profileData: {
  name?: string;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  plan?: string;
  userType?: "smoker" | "non-smoker";
  timezone?: string;
  cigarettesPerDay?: number;
  pricePerPack?: number;
  pricePerCigarette?: number;
  smokingYears?: number;
  quitDate?: string;
  smokerProfile?: any;
  fitnessProfile?: any;
  emergencyContact?: { name?: string; phone?: string; relationship?: string };
  expoPushToken?: string;
  onboardingComplete?: boolean;
}) => API.put<any>("/api/v1/auth/profile", profileData);

export const refreshTokenApi = (refreshToken: string) =>
  API.post<any>("/api/v1/auth/refresh-token", { refreshToken });

export const getProfile = () =>
  API.get<any>("/api/v1/profile");

export const getGamificationStats = () =>
  API.get<any>("/api/v1/gamification");

export const deleteAccountApi = () =>
  API.delete<any>("/api/v1/auth/account");

// ---------- PROGRESS & STATS (Canonical /api/v1/progress) ----------
export const fetchProgressStats = () =>
  API.get<any>("/api/v1/progress/stats");

export const fetchProgressRange = (range = "7d") =>
  API.get<any>(`/api/v1/progress?range=${range}`);

export const recordMood = (mood: number | "great" | "good" | "okay" | "struggling" | "bad", note?: string) => {
  const moodMap: Record<string, number> = { bad: 1, struggling: 1, okay: 2, good: 4, great: 5 };
  const numericMood = typeof mood === "number" ? mood : (moodMap[mood] ?? 3);
  return API.post<any>("/api/v1/progress/mood", { mood: numericMood, note });
};

export const fetchMoodHistory = () =>
  API.get<any>("/api/v1/progress/mood");

export const awardCoins = (coins: number, reason: string) =>
  API.post<any>("/api/v1/rewards/earn-xp", { xp: coins, action: reason || "general" });

export const fetchAiInsight = (force = false) =>
  API.get<any>(`/api/v1/ai/daily-tip${force ? "?force=true" : ""}`);

// ---------- SOS & CRAVINGS (Canonical /api/v1/progress) ----------
export const logCraving = (intensity?: number, trigger?: string, notes?: string, resisted = true, interventionUsed = "sos_room") =>
  API.post<any>("/api/v1/progress/craving", {
    intensity: intensity ?? 4,
    trigger: trigger ?? "urge",
    triggerType: trigger ?? "urge",
    resisted,
    interventionUsed,
    notes,
  });

export const fetchCravingsCount = () =>
  API.get<any>("/api/v1/progress/cravings-count");

// ---------- AI SERVICES (Canonical /api/v1/ai & /api/v1/chat) ----------
export const fetchQuitPlan = (data?: { cigarettesPerDay?: number; smokingYears?: number; triggers?: string[] }) =>
  API.post<any>("/api/v1/ai/quit-plan-suggest", data || {});

export const fetchRiskAnalysis = (data?: { cigarettesPerDay?: number; smokingYears?: number; age?: number }) =>
  API.post<any>("/api/v1/ai/disease-risk", data || {});

export const sendAiChat = (content: string, sessionId = "default") =>
  API.post<any>("/api/v1/chat/message", { content, sessionId });

export const fetchFitnessPlan = (data?: { goal?: string; level?: string; daysPerWeek?: number; sport?: string }) =>
  API.post<any>("/api/v1/ai/fitness-plan", data || {});

export const fetchConfidenceScript = (trigger: string, intensity?: number) =>
  API.post<any>("/api/v1/ai/confidence-script", { trigger, intensity });

export const analyzeMealImage = (imageBase64?: string, mealDescription?: string) =>
  API.post<any>("/api/v1/ai/analyze-meal", { imageBase64, mealDescription });

export const runGoalsAgent = (progressData?: any) =>
  API.post<any>("/api/v1/goals/agent", { progressData });

export const fetchDailyTip = () =>
  API.get<any>("/api/v1/ai/daily-tip");

// ---------- GEOFENCING (Canonical /api/v1/geofencing) ----------
export const fetchNearbyHotspots = (lat?: number, lng?: number, radius?: number) => {
  const params = new URLSearchParams();
  if (lat !== undefined) params.append("lat", String(lat));
  if (lng !== undefined) params.append("lng", String(lng));
  if (radius !== undefined) params.append("radius", String(radius));
  const qs = params.toString();
  return API.get<any>(`/api/v1/geofencing/hotspots${qs ? `?${qs}` : ""}`);
};

export const reportHotspot = (hotspotData: { name: string; label?: string; latitude: number; longitude: number; type?: string }) =>
  API.post<any>("/api/v1/geofencing/add-hotspot", hotspotData);

export const detectHotspotRiskApi = (latitude: number, longitude: number, localHour?: number) =>
  API.post<any>("/api/v1/geofencing/detect", { latitude, longitude, localHour });

export const deleteHotspotApi = (id: string) =>
  API.delete<any>(`/api/v1/geofencing/hotspots/${id}`);

// ---------- NUTRITION (Canonical /api/v1/nutrition) ----------
export const logNutritionMeal = (mealData: { name?: string; calories?: number; protein?: number; carbs?: number; fat?: number; time?: string; waterLitres?: number; isAiEstimate?: boolean }) =>
  API.post<any>("/api/v1/nutrition/log", mealData);

export const fetchTodayNutrition = () =>
  API.get<any>("/api/v1/nutrition/today");

export const fetchNutritionHistory = (days = 7) =>
  API.get<any>(`/api/v1/nutrition/history?days=${days}`);

export const fetchNutritionSummary = (range = "7d") =>
  API.get<any>(`/api/v1/nutrition/summary?range=${range}`);

export const updateNutritionMeal = (mealId: string, mealData: { name?: string; calories?: number; protein?: number; carbs?: number; fat?: number; time?: string }) =>
  API.put<any>(`/api/v1/nutrition/meals/${mealId}`, mealData);

export const deleteNutritionMeal = (mealId: string) =>
  API.delete<any>(`/api/v1/nutrition/meals/${mealId}`);

// ---------- PLANS & FITSQUAD (Canonical /api/v1/plans & /api/v1/fitsquad) ----------
export const updatePlanApi = (id: string, data: { planType: string; planName: string }) =>
  API.put<any>(`/api/v1/plans/${id}`, data);

export const leaveSquadApi = (id: string) =>
  API.post<any>(`/api/v1/fitsquad/${id}/leave`);

// ---------- STEPS & PADYATRA (Canonical /api/v1/steps) ----------
export const syncStepCount = (steps: number, distanceKm?: number, caloriesBurned?: number, date?: string) =>
  API.post<any>("/api/v1/steps/sync", { steps, distanceKm, caloriesBurned, date });

export const fetchPadyatraProgress = (route = "dandi_march") =>
  API.get<any>(`/api/v1/steps/padyatra?route=${route}`);

// ---------- GOALS (Canonical /api/v1/goals) ----------
export const createGoalApi = (goalData: { title: string; description?: string; targetValue?: number; unit?: string; dueDate?: string; category?: string; aiSuggested?: boolean }) =>
  API.post<any>("/api/v1/goals", goalData);

export const fetchMyGoals = (status?: string) =>
  API.get<any>(`/api/v1/goals${status ? `?status=${status}` : ""}`);

export const updateGoalApi = (id: string, updateData: { currentValue?: number; isCompleted?: boolean; title?: string }) =>
  API.patch<any>(`/api/v1/goals/${id}`, updateData);

export const deleteGoalApi = (id: string) =>
  API.delete<any>(`/api/v1/goals/${id}`);

// ---------- REWARDS & XP (Canonical /api/v1/rewards) ----------
export const fetchXPStats = () =>
  API.get<any>("/api/v1/rewards/xp");

export const earnXPAction = (amount: number, action: string, metadata?: any) =>
  API.post<any>("/api/v1/rewards/earn-xp", { amount, action, metadata });

export const fetchAchievements = () =>
  API.get<any>("/api/v1/rewards/achievements");

export const fetchRewardsStore = () =>
  API.get<any>("/api/v1/rewards/store");

export const redeemStoreReward = (id: string) =>
  API.post<any>(`/api/v1/rewards/redeem/${id}`);

// ---------- NOTIFICATIONS (Canonical /api/v1/notifications) ----------
export const registerPushToken = (expoPushToken?: string, fcmToken?: string) =>
  API.post<any>("/api/v1/notifications/register-token", { expoPushToken, fcmToken });

// ---------- CHAT (Canonical /api/v1/chat) ----------
export const sendChatMessage = (content: string, sessionId = "default") =>
  API.post<any>("/api/v1/chat/message", { content, sessionId });

export const fetchChatHistory = (limit = 30) =>
  API.get<any>(`/api/v1/chat/history?limit=${limit}`);

export const clearChatHistory = () =>
  API.delete<any>("/api/v1/chat/history");

export default API;
