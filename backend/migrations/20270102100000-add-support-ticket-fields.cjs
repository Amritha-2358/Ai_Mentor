"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("CourseReports");

    // Add priority
    if (!table.priority) {
      await queryInterface.addColumn("CourseReports", "priority", {
        type: Sequelize.ENUM("low", "normal", "high", "urgent"),
        allowNull: false,
        defaultValue: "normal",
      });
    }

    // Add conversation messages
    if (!table.messages) {
      await queryInterface.addColumn("CourseReports", "messages", {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: [],
      });
    }

    // Add rejected to existing status enum
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_CourseReports_status"
      ADD VALUE IF NOT EXISTS 'rejected';
    `);
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable("CourseReports");

    if (table.messages) {
      await queryInterface.removeColumn("CourseReports", "messages");
    }

    if (table.priority) {
      await queryInterface.removeColumn("CourseReports", "priority");
    }

    // PostgreSQL enum value 'rejected' is intentionally retained.
  },
};