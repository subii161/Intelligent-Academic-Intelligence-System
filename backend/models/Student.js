const mongoose = require("mongoose");

const achievementSchema = new mongoose.Schema({
  title: String,
  description: String,
  fileUrl: String,
  status: {
    type: String,
    enum: ["Pending", "Approved", "Rejected"],
    default: "Pending"
  },
  submittedAt: {
    type: Date,
    default: Date.now
  }
});

const noteSchema = new mongoose.Schema({
  title: String,
  content: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const studentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    attendance: {
      type: Number,
      default: 0
    },

    attendanceRecords: [
      {
        date: String, // e.g. "YYYY-MM-DD"
        slots: [
          {
            time: String, // e.g., "8:45 to 10:20"
            status: {
              type: String,
              enum: ["Present", "Absent"]
            }
          }
        ]
      }
    ],

    marks: [
      {
        semester: Number,
        subjects: [
          {
            name: String,
            mark: Number
          }
        ],
        cgpa: Number
      }
    ],

    achievements: [achievementSchema],

    notes: [noteSchema]

  },
  { timestamps: true }
);

module.exports = mongoose.model("Student", studentSchema);