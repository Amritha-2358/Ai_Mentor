import express from "express";
import {createReport, getMyReports, getMyReport,  replyToMyReport,}from "../controllers/reportController.js";import { protect } from "../middleware/authMiddleware.js";
import validate from "../middleware/validate.js";
import { createReportSchema } from "../schemas/reportSchema.js";

const router = express.Router();

router.post("/", protect, validate(createReportSchema), createReport);
router.get("/", protect, getMyReports);
router.get("/:id", protect, getMyReport);
router.post("/:id/replies", protect, replyToMyReport);

export default router;
