import { Op } from "sequelize";
import { sequelize } from "../config/db.js";
import User from "../models/User.js";
import { createNotification } from "./notificationController.js";
import AdminNotification from "../models/AdminNotification.js";
import CourseReport from "../models/CourseReport.js";
import { sendServerError } from "../utils/apiError.js";
// Roles that moderate course reports. These are the User.role enum values in
// backend/models/User.js ("superadmin" is lowercase there, as in
// communityController and sidebarController). The separate Admin table
// (issue #116) is not queried here.
export const MODERATOR_ROLES = ["admin", "superadmin"];

// AdminNotifications.message is a VARCHAR(255) column.
const DASHBOARD_MESSAGE_MAX_LENGTH = 255;

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 3)}...` : text);

// @desc    Submit a course report and notify every moderator
// @route   POST /api/course-reports
// @access  Private
//
// The report, the per-moderator notifications and the admin dashboard
// notification are written in a single transaction: either all of them are
// persisted or none are. On any failure the request answers 500 with nothing
// saved, so the client can safely retry without creating a duplicate report.
export const createReport = async (req, res) => {
  if (!req.user || !req.user.id) {
    return res.status(401).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "User not authenticated",
        details: [],
      },
    });
  }

  const { reportType, subType, description, courseName, email, phone } = req.body;

  try {
    const report = await sequelize.transaction(async (transaction) => {
      const created = await CourseReport.create(
        {
          userId: req.user.id,
          reportType,
          subType,
          description,
          courseName: courseName || null,
          email: email || null,
          phone: phone || null,
        },
        { transaction },
      );

      const moderators = await User.findAll({
        where: { role: { [Op.in]: MODERATOR_ROLES } },
        attributes: ["id"],
        transaction,
      });

      const reporterName = req.user.name || "A user";
      const subTypeLabel = subType ? ` (${subType})` : "";
      const courseLabel = courseName ? ` for course "${courseName}"` : "";
      const descriptionLabel = description
        ? `: "${description.slice(0, 100)}${description.length > 100 ? "..." : ""}"`
        : "";
      const message = `${reporterName} reported a course issue${courseLabel}${subTypeLabel}${descriptionLabel}`;

      for (const moderator of moderators) {
        // With a transaction, createNotification rethrows instead of swallowing.
        await createNotification(moderator.id, {
          title: "Course Report Submitted",
          message,
          type: "security",
          metadata: {
            reportId: created.id,
            reportType,
            subType,
            courseName,
          },
          transaction,
        });
      }

      await AdminNotification.create(
        {
          title: "Course Report Submitted",
          message: truncate(message, DASHBOARD_MESSAGE_MAX_LENGTH),
          type: "report",
        },
        { transaction },
      );

      return created;
    });

    return res.status(201).json(report);
  } catch (err) {
    return sendServerError(req, res, err, "reportController.createReport");
  }
};
// @desc Get logged-in learner's support tickets
// @route GET /api/course-reports
export const getMyReports = async (req, res) => {
  try {
    const reports = await CourseReport.findAll({
      where: { userId: req.user.id },
      order: [["createdAt", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      data: reports,
    });
  } catch (err) {
    return sendServerError(req, res, err, "reportController.getMyReports");
  }
};

// @desc Get one learner's ticket
// @route GET /api/course-reports/:id
export const getMyReport = async (req, res) => {
  try {
    const report = await CourseReport.findOne({
      where: {
        id: req.params.id,
        userId: req.user.id,
      },
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (err) {
    return sendServerError(req, res, err, "reportController.getMyReport");
  }
};

// @desc Reply to learner's ticket
// @route POST /api/course-reports/:id/replies
export const replyToMyReport = async (req, res) => {
  try {
    const message = req.body.message?.trim();

    if (!message || message.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message is required and must not exceed 5000 characters",
      });
    }

    const report = await CourseReport.findOne({
      where: {
        id: req.params.id,
        userId: req.user.id,
      },
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    const messages = Array.isArray(report.messages)
      ? report.messages
      : [];

    messages.push({
      userId: req.user.id,
      role: "learner",
      message,
      createdAt: new Date().toISOString(),
    });

    report.messages = messages;
    report.changed("messages", true);
    await report.save();

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (err) {
    return sendServerError(req, res, err, "reportController.replyToMyReport");
  }
};
