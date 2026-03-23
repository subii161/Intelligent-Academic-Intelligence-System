const mongoose = require("mongoose");

const achievementSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    title: String,
    description: String,
    category: String,
    date: Date,
    fileUrl: String,

    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    status: {
      type: String,
      enum: ["Pending", "Faculty Approved", "Approved", "Rejected"],
      default: "Pending"
    }

  },
  { timestamps: true }
);

module.exports = mongoose.model("Achievement", achievementSchema);