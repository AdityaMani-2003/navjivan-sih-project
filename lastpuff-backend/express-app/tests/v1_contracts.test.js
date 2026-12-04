process.env.NODE_ENV = "test";
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../server.js";
import { setupTestDB } from "./helpers/db.js";

describe("Phase 2 - Canonical v1 API Contracts", () => {
  setupTestDB();

  let authToken;

  beforeEach(async () => {
    const signupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send({
        name: "Contract Tester",
        email: `contract_${Date.now()}_${Math.random().toString(36).slice(2)}@navjivan.app`,
        password: "Password1234!",
        userType: "smoker",
      });

    assert.equal(signupRes.status, 201);
    authToken = signupRes.body.data.token;
  });

  describe("Rewards & XP", () => {
    it("POST /api/v1/rewards/earn-xp awards server-authoritative XP for craving_resisted", async () => {
      const res = await request(app)
        .post("/api/v1/rewards/earn-xp")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ action: "craving_resisted" });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.xpEarned, 50); // XP_ACTION_TABLE["craving_resisted"] = 50
    });

    it("GET /api/v1/rewards/xp returns level and XP", async () => {
      // Award some XP first
      await request(app)
        .post("/api/v1/rewards/earn-xp")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ action: "daily_checkin" });

      const res = await request(app)
        .get("/api/v1/rewards/xp")
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.xp >= 25, true);
    });
  });

  describe("Steps & Padyatra Accumulation", () => {
    it("accumulates multiple step deltas on the same day without overwriting", async () => {
      // First sync: 2,000 steps
      const res1 = await request(app)
        .post("/api/v1/steps/sync")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ stepsDelta: 2000, route: "dandi_march" });

      assert.equal(res1.status, 200);
      assert.equal(res1.body.data.stepsToday, 2000);
      assert.equal(res1.body.data.kmToday, 1.6); // 2000 * 0.0008

      // Second sync: 3,000 steps delta
      const res2 = await request(app)
        .post("/api/v1/steps/sync")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ stepsDelta: 3000, route: "dandi_march" });

      assert.equal(res2.status, 200);
      assert.equal(res2.body.data.stepsToday, 5000); // 2000 + 3000 = 5000
      assert.equal(res2.body.data.kmToday, 4.0); // 5000 * 0.0008
      assert.equal(res2.body.data.totalKmWalked >= 4.0, true);
    });

    it("GET /api/v1/steps/padyatra returns authoritative route config and progress", async () => {
      const res = await request(app)
        .get("/api/v1/steps/padyatra?route=dandi_march")
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.route.id, "dandi_march");
      assert.equal(res.body.data.route.totalKm, 390);
      assert.equal(Array.isArray(res.body.data.route.landmarks), true);
    });
  });

  describe("Nutrition & Summary", () => {
    it("logs a meal, updates it, and fetches nutrition summary", async () => {
      // Log meal
      const logRes = await request(app)
        .post("/api/v1/nutrition/log")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          name: "Oatmeal with Almonds",
          calories: 350,
          protein: 12,
          carbs: 45,
          fat: 8,
          waterLitres: 1.5,
        });

      assert.equal(logRes.status, 201);
      assert.equal(logRes.body.success, true);
      assert.equal(logRes.body.data.meals.length, 1);
      const mealId = logRes.body.data.meals[0]._id;

      // Update meal
      const updateRes = await request(app)
        .put(`/api/v1/nutrition/meals/${mealId}`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ calories: 400, protein: 15 });

      assert.equal(updateRes.status, 200);
      const updatedMeal = updateRes.body.data.meals.find((m) => m._id.toString() === mealId.toString());
      assert.equal(updatedMeal.calories, 400);
      assert.equal(updatedMeal.protein, 15);

      // Fetch 7d summary
      const summaryRes = await request(app)
        .get("/api/v1/nutrition/summary?range=7d")
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(summaryRes.status, 200);
      assert.equal(summaryRes.body.success, true);
      assert.equal(summaryRes.body.data.range, "7d");
      assert.equal(Array.isArray(summaryRes.body.data.days), true);
    });
  });

  describe("Community, Comments & Reports", () => {
    it("creates post, adds comment, reports post, and deletes comment", async () => {
      // 1. Create text post
      const postRes = await request(app)
        .post("/api/v1/community/posts")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ content: "Day 5 smoke free, feeling stronger every hour!", userType: "smoker" });

      assert.equal(postRes.status, 201);
      assert.equal(postRes.body.success, true);
      const postId = postRes.body.data._id;
      assert.ok(postId);

      // 2. Add comment
      const commentRes = await request(app)
        .post(`/api/v1/community/posts/${postId}/comments`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ content: "Proud of you! Keep going!" });

      assert.equal(commentRes.status, 201);
      const commentId = commentRes.body.data._id;
      assert.ok(commentId);

      // 3. Report post
      const reportRes = await request(app)
        .post(`/api/v1/community/posts/${postId}/report`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ reason: "Spam check" });

      assert.equal(reportRes.status, 201);
      assert.equal(reportRes.body.success, true);
      assert.equal(reportRes.body.data.postId, postId);

      // 4. Delete comment
      const delCommentRes = await request(app)
        .delete(`/api/v1/community/comments/${commentId}`)
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(delCommentRes.status, 200);
    });
  });

  describe("FitSquad Creation & Leave", () => {
    it("creates squad, joins, and leaves squad", async () => {
      const squadRes = await request(app)
        .post("/api/v1/fitsquad/create")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          name: "Morning Warriors",
          description: "Daily steps accountability group",
          maxMembers: 15,
        });

      assert.equal(squadRes.status, 201);
      const squadId = squadRes.body.data._id;

      // Leave squad
      const leaveRes = await request(app)
        .post(`/api/v1/fitsquad/${squadId}/leave`)
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(leaveRes.status, 200);
      assert.equal(leaveRes.body.data.archived, true); // only member left -> archived
    });
  });

  describe("Progress Mood & Cravings", () => {
    it("records mood and fetches cravings count", async () => {
      const moodRes = await request(app)
        .post("/api/v1/progress/mood")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ mood: 4, moodNote: "Energized and focused" });

      assert.equal(moodRes.status, 200);
      assert.equal(moodRes.body.data.mood, 4);

      const cravingsCountRes = await request(app)
        .get("/api/v1/progress/cravings-count")
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(cravingsCountRes.status, 200);
      assert.equal(typeof cravingsCountRes.body.data.total, "number");
    });
  });

  describe("Plans, Agentic Goals, Geofencing Detection & Honest AI", () => {
    it("generates recommendation, switches plan, and materializes tasks", async () => {
      const genRes = await request(app)
        .post("/api/v1/recommendation/generate")
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(genRes.status, 200);
      const planId = genRes.body.data.plan._id;

      const switchRes = await request(app)
        .put(`/api/v1/plans/${planId}`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ planType: "cold_turkey", planName: "Navjivan Cold Turkey Freedom Protocol" });

      assert.equal(switchRes.status, 200);
      assert.equal(switchRes.body.data.planType, "cold_turkey");

      const tasksRes = await request(app)
        .get("/api/v1/tasks/today")
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(tasksRes.status, 200);
      assert.equal(Array.isArray(tasksRes.body.data), true);
      assert.equal(tasksRes.body.data.length > 0, true);
    });

    it("synthesizes and persists Agentic AI goals and allows completion", async () => {
      const agentRes = await request(app)
        .post("/api/v1/goals/agent")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ userType: "smoker" });

      assert.equal(agentRes.status, 200);
      assert.equal(Array.isArray(agentRes.body.data.goals), true);
      assert.equal(agentRes.body.data.goals.length > 0, true);

      const firstGoalId = agentRes.body.data.goals[0]._id;
      const patchRes = await request(app)
        .patch(`/api/v1/goals/${firstGoalId}`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ isCompleted: true });

      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.body.data.isCompleted, true);
    });

    it("evaluates Hotspot Detection Model and deletes hotspot", async () => {
      const addRes = await request(app)
        .post("/api/v1/geofencing/add-hotspot")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ latitude: 28.6139, longitude: 77.209, label: "Test Tapri" });

      assert.equal(addRes.status, 201);
      const hotspotId = addRes.body.data._id;

      const detectRes = await request(app)
        .post("/api/v1/geofencing/detect")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ latitude: 28.6140, longitude: 77.209, localHour: 17 });

      assert.equal(detectRes.status, 200);
      assert.equal(typeof detectRes.body.data.riskScore, "number");
      assert.equal(detectRes.body.data.inHotspot, true);

      const delRes = await request(app)
        .delete(`/api/v1/geofencing/hotspots/${hotspotId}`)
        .set("Authorization", `Bearer ${authToken}`);

      assert.equal(delRes.status, 200);
    });

    it("returns qualitative disease-risk bands without invented percentages and 503 on daily-tip without AI key", async () => {
      const riskRes = await request(app)
        .post("/api/v1/ai/disease-risk")
        .set("Authorization", `Bearer ${authToken}`)
        .send({ cigarettesPerDay: 15, smokingYears: 5 });

      assert.equal(riskRes.status, 200);
      assert.equal(Array.isArray(riskRes.body.data.risks), true);
      assert.equal(riskRes.body.data.risks[0].risk_percentage, undefined);
      assert.ok(riskRes.body.data.risks[0].riskBand);

      const prevKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;
      const tipRes = await request(app)
        .get("/api/v1/ai/daily-tip?force=1")
        .set("Authorization", `Bearer ${authToken}`);
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;

      assert.equal(tipRes.status, 503);
      assert.equal(tipRes.body.error.code, "AI_UNAVAILABLE");
    });
  });
});
