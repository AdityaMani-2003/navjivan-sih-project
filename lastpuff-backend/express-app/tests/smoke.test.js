process.env.NODE_ENV = "test";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../server.js";
import { setupTestDB } from "./helpers/db.js";

describe("Smoke Test - Server Health", () => {
  setupTestDB();

  it("GET /api/v1/health returns status ok and db connected", async () => {
    const res = await request(app).get("/api/v1/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.db, "connected");
  });

  it("GET / returns Navjivan API info", async () => {
    const res = await request(app).get("/");
    assert.equal(res.status, 200);
    assert.equal(res.body.app, "Navjivan API");
  });
});
