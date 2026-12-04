import express from "express";
import {
  getPublicSquads,
  createSquad,
  joinSquad,
  leaveSquad,
  getSquadById,
} from "../controllers/fitSquad.controller.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getPublicSquads);
router.get("/public", getPublicSquads);
router.post("/", createSquad);
router.post("/create", createSquad);
router.get("/:id", getSquadById);
router.post("/:id/join", joinSquad);
router.post("/:id/leave", leaveSquad);

export default router;
