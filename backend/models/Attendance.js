const mongoose = require("mongoose");

const attendanceSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  present: Number,
  absent: Number,
});

module.exports = mongoose.model("Attendance", attendanceSchema);