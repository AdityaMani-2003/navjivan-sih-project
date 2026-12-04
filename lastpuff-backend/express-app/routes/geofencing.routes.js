import express from "express";
import {
  getNearbyHotspots,
  addHotspot,
  checkEntry,
  deleteHotspot,
  detectHotspotRisk,
} from "../controllers/geofencingController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = express.Router();

// SEC-3: Authenticated access for geofencing reads and writes
router.use(authMiddleware);

router.post("/hotspots", getNearbyHotspots);
router.get("/hotspots", getNearbyHotspots);
router.post("/add-hotspot", addHotspot);
router.post("/hotspot", addHotspot); // Canonical helper support
router.post("/check-entry", checkEntry);
router.post("/detect", detectHotspotRisk);
router.delete("/hotspots/:id", deleteHotspot);

export default router;
