process.env.NODE_ENV = "test";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../server.js";
import { setupTestDB } from "./helpers/db.js";

describe("Phase 1 - Security & Auth Hardening", () => {
  setupTestDB();

  describe("SEC-1: Demo token backdoor elimination", () => {
    it("rejects demo_jwt_token_sample with 401", async () => {
      const res = await request(app)
        .get("/api/v1/profile")
        .set("Authorization", "Bearer demo_jwt_token_sample");
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error?.code, "UNAUTHORIZED");
    });

    it("rejects any token starting with demo_ with 401", async () => {
      const res = await request(app)
        .post("/api/v1/chat/message")
        .set("Authorization", "Bearer demo_attacker_token")
        .send({ message: "hello" });
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    it("rejects guest_token with 401", async () => {
      const res = await request(app)
        .get("/api/v1/tasks/today")
        .set("Authorization", "Bearer guest_token");
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });
  });

  describe("SEC-3: Geofencing authenticated endpoints", () => {
    it("rejects unauthenticated GET /api/v1/geofencing/hotspots with 401", async () => {
      const res = await request(app).get("/api/v1/geofencing/hotspots");
      assert.equal(res.status, 401);
    });

    it("rejects unauthenticated POST /api/v1/geofencing/hotspots with 401", async () => {
      const res = await request(app).post("/api/v1/geofencing/hotspots").send({ lat: 19.07, lng: 72.87 });
      assert.equal(res.status, 401);
    });
  });

  describe("SEC-5 & SEC-6: Auth validation & JWT lifecycle", () => {
    it("returns 422 if password is shorter than 8 chars", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Test User",
          email: "testshort@navjivan.app",
          password: "short",
        });
      assert.equal(res.status, 422);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error?.code, "VALIDATION_ERROR");
    });

    it("returns 422 on invalid email format", async () => {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Test User",
          email: "invalid-email-address",
          password: "ValidPassword123!",
        });
      assert.equal(res.status, 422);
      assert.equal(res.body.success, false);
    });

    it("successfully registers user, logs in, and refreshes token", async () => {
      // 1. Signup
      const signupRes = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          name: "Antigravity Tester",
          email: "tester@navjivan.app",
          password: "StrongPassword123!",
          userType: "smoker",
        });
      assert.equal(signupRes.status, 201);
      assert.equal(signupRes.body.success, true);
      assert.ok(signupRes.body.data.token);
      assert.ok(signupRes.body.data.refreshToken);
      assert.equal(signupRes.body.data.user.email, "tester@navjivan.app");
      assert.equal(signupRes.body.data.user.passwordHash, undefined); // sanitized

      const { token, refreshToken } = signupRes.body.data;

      // 2. Access protected route with token
      const profileRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);
      assert.equal(profileRes.status, 200);
      assert.equal(profileRes.body.success, true);
      assert.equal(profileRes.body.data.email, "tester@navjivan.app");

      // 3. Login
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: "tester@navjivan.app",
          password: "StrongPassword123!",
        });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.body.success, true);
      assert.ok(loginRes.body.data.token);

      // 4. Refresh token
      const refreshRes = await request(app)
        .post("/api/v1/auth/refresh-token")
        .send({ refreshToken });
      assert.equal(refreshRes.status, 200);
      assert.equal(refreshRes.body.success, true);
      assert.ok(refreshRes.body.data.token);
      assert.ok(refreshRes.body.data.refreshToken);

      // 5. Test invalid password
      const badLogin = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: "tester@navjivan.app",
          password: "WrongPassword!",
        });
      assert.equal(badLogin.status, 401);
      assert.equal(badLogin.body.success, false);
    });
  });
});
